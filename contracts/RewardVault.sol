// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {PrivateBNB} from "./PrivateBNB.sol";

interface IWBNB is IERC20 {
    function deposit() external payable;
}

/// @title Reward vault
/// @notice Pays token rewards with public rules and private amounts.
///         Public: limit per wallet, paid wallets, declared insiders, and both totals once a drop closes.
///         Private: every single amount. Only the wallet paid and the project can decrypt it.
/// @dev Amounts are in cWBNB units (6 decimals).
contract RewardVault {
    struct Drop {
        uint64 limit; // most one wallet can get in this drop
        uint32 holders; // paid wallets that are not declared insiders
        uint32 insiders; // paid wallets that are declared insiders
        bool closed;
        euint64 total;
        euint64 insiderTotal;
    }

    /// @notice A drop with fewer holders can't close, because its total would give amounts away.
    uint32 public constant MIN_HOLDERS = 3;
    /// @notice Wallets per transaction. Keeps the encrypted work under the network's cap.
    uint256 public constant MAX_BATCH = 10;

    IWBNB public immutable wbnb;
    PrivateBNB public immutable cwbnb;
    address public immutable project;

    Drop[] private _drops;
    mapping(uint256 dropId => mapping(address wallet => euint64)) private _amounts;
    mapping(uint256 dropId => address[]) private _wallets;
    mapping(address wallet => bool) public isInsider;
    address[] private _insiders;

    event Funded(uint256 amount);
    event InsiderDeclared(address indexed wallet);
    event DropOpened(uint256 indexed dropId, uint64 limit);
    event RewardSent(uint256 indexed dropId, address indexed wallet, bool insider);
    event DropClosed(uint256 indexed dropId, bytes32 total, bytes32 insiderTotal);

    error NotProject();
    error DropStillOpen();
    error NoOpenDrop();
    error BadLimit();
    error BadBatch();
    error BadWallet();
    error TooFewHolders();
    error NothingToFund();

    modifier onlyProject() {
        if (msg.sender != project) revert NotProject();
        _;
    }

    constructor(IWBNB wbnb_, PrivateBNB cwbnb_, address project_) {
        if (project_ == address(0) || cwbnb_.underlying() != address(wbnb_)) revert BadWallet();
        FHE.setCoprocessor(ZamaConfig.getBscCoprocessorConfig());
        wbnb = wbnb_;
        cwbnb = cwbnb_;
        project = project_;
    }

    /// @notice Trading tax lands here as plain BNB. Kept empty so it works with little gas.
    receive() external payable {}

    /// @notice Turns the BNB held here into private BNB for rewards. Anyone can call it.
    function fund() external {
        uint256 amount = address(this).balance;
        amount -= amount % cwbnb.rate();
        if (amount == 0) revert NothingToFund();
        wbnb.deposit{value: amount}();
        wbnb.approve(address(cwbnb), amount);
        cwbnb.wrap(address(this), amount);
        _sharePot();
        emit Funded(amount);
    }

    /// @notice Declares insider wallets for good. Not possible while a drop is open.
    function declareInsiders(address[] calldata wallets) external onlyProject {
        if (_isOpen()) revert DropStillOpen();
        for (uint256 i; i < wallets.length; ++i) {
            _declare(wallets[i]);
        }
    }

    /// @notice Opens a drop. Its limit is public and can't change afterwards.
    function openDrop(uint64 limit) external onlyProject returns (uint256 dropId) {
        if (_isOpen()) revert DropStillOpen();
        if (limit == 0) revert BadLimit();
        dropId = _drops.length;
        euint64 zero = FHE.asEuint64(0);
        FHE.allowThis(zero);
        _drops.push(Drop({limit: limit, holders: 0, insiders: 0, closed: false, total: zero, insiderTotal: zero}));
        emit DropOpened(dropId, limit);
    }

    /// @notice Pays up to MAX_BATCH wallets. Anything that would pass the limit pays 0,
    ///         and the transaction looks the same either way.
    function send(address[] calldata wallets, externalEuint64[] calldata amounts, bytes calldata proof)
        external
        onlyProject
    {
        if (!_isOpen()) revert NoOpenDrop();
        if (wallets.length == 0 || wallets.length > MAX_BATCH || wallets.length != amounts.length) revert BadBatch();
        uint256 dropId = _drops.length - 1;
        Drop storage d = _drops[dropId];
        euint64 total = d.total;
        euint64 insiderTotal = d.insiderTotal;
        for (uint256 i; i < wallets.length; ++i) {
            euint64 sent = _pay(dropId, wallets[i], FHE.fromExternal(amounts[i], proof));
            total = FHE.add(total, sent);
            if (isInsider[wallets[i]]) insiderTotal = FHE.add(insiderTotal, sent);
        }
        FHE.allowThis(total);
        FHE.allowThis(insiderTotal);
        d.total = total;
        d.insiderTotal = insiderTotal;
        _sharePot();
    }

    /// @notice Ends the drop and makes its two totals public.
    function closeDrop() external onlyProject {
        if (!_isOpen()) revert NoOpenDrop();
        uint256 dropId = _drops.length - 1;
        Drop storage d = _drops[dropId];
        if (d.holders < MIN_HOLDERS) revert TooFewHolders();
        d.closed = true;
        FHE.makePubliclyDecryptable(d.total);
        FHE.makePubliclyDecryptable(d.insiderTotal);
        emit DropClosed(dropId, FHE.toBytes32(d.total), FHE.toBytes32(d.insiderTotal));
    }

    function dropCount() public view returns (uint256) {
        return _drops.length;
    }

    function getDrop(uint256 dropId) external view returns (Drop memory) {
        return _drops[dropId];
    }

    /// @notice Wallets paid in a drop, in the order they were first paid.
    function walletsOf(uint256 dropId) external view returns (address[] memory) {
        return _wallets[dropId];
    }

    function insiders() public view returns (address[] memory) {
        return _insiders;
    }

    /// @notice Encrypted amount a wallet got. Only that wallet and the project can decrypt it.
    function amountOf(uint256 dropId, address wallet) external view returns (euint64) {
        return _amounts[dropId][wallet];
    }

    function _declare(address wallet) internal {
        if (wallet == address(0)) revert BadWallet();
        if (isInsider[wallet]) return;
        isInsider[wallet] = true;
        _insiders.push(wallet);
        emit InsiderDeclared(wallet);
    }

    function _isOpen() private view returns (bool) {
        return _drops.length != 0 && !_drops[_drops.length - 1].closed;
    }

    /// @dev Pays `want` if it keeps the wallet within the limit, else 0. Returns what really moved.
    function _pay(uint256 dropId, address wallet, euint64 want) private returns (euint64 sent) {
        if (wallet == address(0) || wallet == address(this)) revert BadWallet();
        Drop storage d = _drops[dropId];
        bool insider = isInsider[wallet];
        euint64 before = _amounts[dropId][wallet];
        bool first = !FHE.isInitialized(before);
        if (first) {
            _wallets[dropId].push(wallet);
            if (insider) ++d.insiders;
            else ++d.holders;
        }
        // before never passes the limit, so the subtraction can't underflow
        ebool ok = first ? FHE.le(want, d.limit) : FHE.le(want, FHE.sub(d.limit, before));
        euint64 pay = FHE.select(ok, want, FHE.asEuint64(0));
        FHE.allowTransient(pay, address(cwbnb));
        sent = cwbnb.confidentialTransfer(wallet, pay); // 0 if the pot is short

        euint64 got = first ? sent : FHE.add(before, sent);
        _amounts[dropId][wallet] = got;
        FHE.allowThis(got);
        FHE.allow(got, wallet);
        FHE.allow(got, project);
        emit RewardSent(dropId, wallet, insider);
    }

    /// @dev Lets the project check that the pot covers a drop before sending it.
    function _sharePot() private {
        FHE.allow(cwbnb.confidentialBalanceOf(address(this)), project);
    }
}

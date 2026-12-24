// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPortal, IPortalTypes} from "../flap/IPortal.sol";
import {Distribution} from "../flap/Distribution.sol";

interface IRouter {
    function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256, address[] calldata, address, uint256) external payable;
    function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256, uint256, address[] calldata, address, uint256) external;
}

interface ITaxToken {
    function taxProcessor() external view returns (address);
}

interface ITaxProcessor {
    function dispatch() external;
    function marketQuoteBalance() external view returns (uint256);
}

/// @title Launch rehearsal
/// @notice Never deployed. The app runs it as a read-only call against the live Flap Portal, so anyone can
///         see a whole launch (launch, trades, tax reaching the vault) without spending anything.
contract Rehearsal {
    struct Result {
        address token;
        address pool;
        address vault;
        address factory;
        uint256 traded;
        uint256 tax;
        uint256 rounds;
        string description;
    }

    receive() external payable {}

    function run(
        address portal,
        address router,
        address wbnb,
        IPortalTypes.CreateTaxTokenParams calldata p,
        uint256 buy,
        uint256 maxRounds
    ) external payable returns (Result memory r) {
        Distribution memory none;
        IPortalTypes.CreatorBuyParams memory noBuy;
        (r.token, r.pool) = IPortal(portal).launchTaxTokenV2{value: p.poolQuote}(p, none, noBuy);
        (r.vault, r.factory) = IPortal(portal).getLaunchVault(r.token);
        address processor = ITaxToken(r.token).taxProcessor();
        address[] memory toToken = new address[](2);
        address[] memory toBnb = new address[](2);
        (toToken[0], toToken[1], toBnb[0], toBnb[1]) = (wbnb, r.token, r.token, wbnb);
        IERC20(r.token).approve(router, type(uint256).max);
        while (r.rounds < maxRounds && ITaxProcessor(processor).marketQuoteBalance() == 0) {
            ++r.rounds;
            IRouter(router).swapExactETHForTokensSupportingFeeOnTransferTokens{value: buy}(0, toToken, address(this), block.timestamp);
            uint256 before = address(this).balance;
            IRouter(router).swapExactTokensForETHSupportingFeeOnTransferTokens(
                IERC20(r.token).balanceOf(address(this)) / 2, 0, toBnb, address(this), block.timestamp
            );
            r.traded += buy + address(this).balance - before;
        }
        ITaxProcessor(processor).dispatch();
        r.tax = r.vault.balance;
        (bool ok, bytes memory text) = r.vault.staticcall(abi.encodeWithSignature("description()"));
        if (ok) r.description = abi.decode(text, (string));
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {RewardVault, IWBNB} from "./RewardVault.sol";
import {PrivateBNB} from "./PrivateBNB.sol";
import {DirectLaunchVaultBase} from "./flap/DirectLaunchVaultBase.sol";
import {VaultUISchema, VaultMethodSchema, FieldDescriptor, ApproveAction} from "./flap/IVaultSchemas.sol";

/// @title Launch vault
/// @notice The reward vault of one Flap token. Flap pays it a share of every trade's tax in BNB,
///         and that BNB can only leave as private rewards within a public limit.
contract LaunchVault is RewardVault, DirectLaunchVaultBase {
    address public immutable taxToken;

    /// @param token Predicted address. It has no code yet, so it must not be called here.
    /// @param creator Runs the vault, and is always a declared insider.
    constructor(IWBNB wbnb_, PrivateBNB cwbnb_, address token, address creator, address[] memory insiders_)
        RewardVault(wbnb_, cwbnb_, creator)
    {
        taxToken = token;
        _declare(creator);
        for (uint256 i; i < insiders_.length; ++i) {
            _declare(insiders_[i]);
        }
    }

    function description() public view override returns (string memory) {
        return string.concat(
            "Unlit rewards vault. All BNB it receives is paid out as private rewards by ",
            Strings.toHexString(project),
            ", which can also decrypt every amount. No fee. Limit per wallet, paid wallets, insiders and closed drop totals are public. Declared insiders: ",
            Strings.toString(insiders().length),
            ". Drops: ",
            Strings.toString(dropCount()),
            "."
        );
    }

    function vaultUISchema() public pure override returns (VaultUISchema memory schema) {
        schema.vaultType = "UnlitRewardsVault";
        schema.description = "Private rewards with public rules, paid from trading tax.";
        schema.methods = new VaultMethodSchema[](4);
        schema.methods[0] = _view("dropCount", "Drops so far", "count", "uint256");
        schema.methods[1] = _view("insiders", "Declared insiders", "wallets", "address[]");
        schema.methods[2] = _view("project", "Wallet that runs this vault", "project", "address");
        schema.methods[3].name = "fund";
        schema.methods[3].description = "Turn the tax received so far into private BNB for rewards. Anyone can call it.";
        schema.methods[3].isWriteMethod = true;
    }

    function _view(string memory name, string memory text, string memory out, string memory kind)
        private
        pure
        returns (VaultMethodSchema memory m)
    {
        m.name = name;
        m.description = text;
        m.outputs = new FieldDescriptor[](1);
        m.outputs[0] = FieldDescriptor(out, kind, text, 0);
    }
}

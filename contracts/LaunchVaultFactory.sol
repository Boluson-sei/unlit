// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {LaunchVault} from "./LaunchVault.sol";
import {IWBNB} from "./RewardVault.sol";
import {PrivateBNB} from "./PrivateBNB.sol";
import {DirectLaunchVaultFactoryBase} from "./flap/DirectLaunchVaultFactoryBase.sol";
import {Distribution} from "./flap/Distribution.sol";
import {VaultDataSchema, FieldDescriptor, FactoryPolicy} from "./flap/IVaultSchemas.sol";

/// @title Unlit vault factory for Flap Pool Launch
/// @notice Put it in a launch's VAULT fee slot and the token is born with its own private rewards vault.
/// @dev vaultData = abi.encode(address[] insiders). The creator is always declared too.
contract LaunchVaultFactory is DirectLaunchVaultFactoryBase {
    uint256 public constant MAX_INSIDERS = 20;
    IWBNB public immutable wbnb;
    PrivateBNB public immutable cwbnb;
    mapping(address token => address) public vaultOf;
    address[] private _tokens;

    event VaultCreated(address indexed token, address indexed vault, address indexed creator);

    error NotUpgradeable();

    constructor(IWBNB wbnb_, PrivateBNB cwbnb_) {
        wbnb = wbnb_;
        cwbnb = cwbnb_;
    }

    /// @inheritdoc DirectLaunchVaultFactoryBase
    function newVault(address token, address creator, uint8 launchKind, bytes calldata launchParams)
        external
        override
        onlyHub
        returns (address vault)
    {
        (, Distribution memory d, bytes memory vaultData) = _validateLaunch(token, creator, launchKind, launchParams);
        _requireNoReserveDistribution(d);
        address[] memory insiders = abi.decode(vaultData, (address[]));
        if (insiders.length > MAX_INSIDERS || keccak256(abi.encode(insiders)) != keccak256(vaultData)) revert InvalidVaultData();
        vault = address(new LaunchVault{salt: bytes32(uint256(uint160(token)))}(wbnb, cwbnb, token, creator, insiders));
        vaultOf[token] = vault;
        _tokens.push(token);
        emit VaultCreated(token, vault, creator);
    }

    /// @notice Every token launched with an Unlit vault, oldest first.
    function tokens() external view returns (address[] memory) {
        return _tokens;
    }

    /// @notice Only native BNB: rewards are paid in private BNB.
    function isQuoteTokenSupported(address quoteToken) public pure override returns (bool) {
        return quoteToken == address(0);
    }

    function vaultDataSchema() public pure override returns (VaultDataSchema memory schema) {
        schema.description = "Insider wallets to declare at launch. The creator is always declared. At most 20.";
        schema.fields = new FieldDescriptor[](1);
        schema.fields[0] = FieldDescriptor("wallet", "address", "Insider wallet", 0);
        schema.isArray = true;
    }

    function tokenCreationPolicies() public pure override returns (FactoryPolicy[] memory policies) {}

    /// @notice Vaults can't be upgraded by anyone.
    function upgradeVaultImplementation(address) external pure override {
        revert NotUpgradeable();
    }
}

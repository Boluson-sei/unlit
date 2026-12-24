// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {LaunchVaultFactory, IWBNB, PrivateBNB} from "../LaunchVaultFactory.sol";
/// Local tests only: lets a test account stand in for the Flap Portal.
contract TestLaunchFactory is LaunchVaultFactory {
    address private immutable _hub;
    constructor(IWBNB w, PrivateBNB c, address hub) LaunchVaultFactory(w, c) { _hub = hub; }
    function _getHub() internal view override returns (address) { return _hub; }
}

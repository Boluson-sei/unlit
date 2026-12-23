// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @title Private BNB (cWBNB)
/// @notice Wrapped BNB with encrypted balances. 6 decimals: 1 unit = 0.000001 BNB.
/// @dev Wrapping and unwrapping amounts are public. Transfers in between are not.
contract PrivateBNB is ERC7984ERC20Wrapper {
    constructor(IERC20 wbnb) ERC7984("Confidential Wrapped BNB", "cWBNB", "") ERC7984ERC20Wrapper(wbnb) {
        FHE.setCoprocessor(ZamaConfig.getBscCoprocessorConfig());
    }
}

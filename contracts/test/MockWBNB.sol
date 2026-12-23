// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
/// Local tests only. On BNB testnet the real WBNB is used.
contract MockWBNB is ERC20("Wrapped BNB", "WBNB") {
    function deposit() external payable { _mint(msg.sender, msg.value); }
}

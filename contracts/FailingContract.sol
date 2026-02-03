// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title FailingContract
 * @notice Helper contract for testing failed transaction execution
 * @dev Always reverts when receiving Ether, used to test error handling in multi-sig
 */
contract FailingContract {
    receive() external payable {
        revert("FailingContract: Cannot receive Ether");
    }

    fallback() external payable {
        revert("FailingContract: Cannot receive Ether");
    }
}

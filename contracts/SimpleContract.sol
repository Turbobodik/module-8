// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title SimpleContract
 * @notice Helper contract for testing function calls through multi-sig wallet
 * @dev Used in test suite to verify multi-sig can execute function calls with data
 */
contract SimpleContract {
    uint256 public value;

    function setValue(uint256 _value) external {
        value = _value;
    }

    function getValue() external view returns (uint256) {
        return value;
    }
}

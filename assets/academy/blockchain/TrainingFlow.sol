// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

// One training object. Each rule occupies four bytes: from, role, action, to.
contract TrainingFlow {
    address[] public actors;
    bytes public rules;
    uint8 public stage;
    event Advanced(uint8 previous, uint8 action, uint8 next, address actor);

    constructor(address[] memory accounts, bytes memory table) {
        require(accounts.length >= 2 && accounts.length <= 6);
        for (uint256 i; i < accounts.length; i++) {
            require(accounts[i] != address(0));
            for (uint256 j; j < i; j++) require(accounts[i] != accounts[j]);
        }
        require(table.length >= 8 && table.length <= 24 && table.length % 4 == 0);
        for (uint256 i; i < table.length; i += 4) {
            require(uint8(table[i+1]) < accounts.length);
        }
        actors = accounts;
        rules = table;
    }

    function advance(uint8 action) external {
        bytes memory table = rules;
        for (uint256 i; i < table.length; i += 4) {
            if (uint8(table[i]) == stage && actors[uint8(table[i+1])] == msg.sender
                && uint8(table[i+2]) == action) {
                uint8 next = uint8(table[i+3]);
                emit Advanced(stage, action, next, msg.sender);
                stage = next;
                return;
            }
        }
        revert("Check stage, role and action");
    }
}

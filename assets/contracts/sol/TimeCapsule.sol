// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts@5.6.1/utils/Address.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts@5.6.1/utils/ReentrancyGuard.sol";

/// @title Time capsule: savings that nobody can touch before a date
/// @notice Send coins or tokens to this address. After the date the owner can take them out.
/// @dev Template time-capsule@1 by VERAQIS, https://veraqis.tech/contracts/builder/
contract TimeCapsule is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice SHA-256 of the description file this contract was made from.
    bytes32 public immutable passport;
    address public immutable owner;
    uint256 public immutable opensAt;
    /// @notice May take the savings if the owner does not come. Zero means nobody.
    address public immutable backup;
    /// @notice The backup person's date. Zero means there is none.
    uint256 public immutable backupFrom;

    event PutIn(address indexed from, uint256 amount);
    event TakenOut(address indexed by, address indexed token, uint256 amount);

    error BadTerms(string reason);
    error OnlyFor(address who);
    error StillLocked(uint256 opensAt);
    error Empty();

    constructor(bytes32 passport_, address owner_, uint256 opensAt_, address backup_, uint256 backupAfterDays) {
        if (owner_ == address(0)) revert BadTerms("empty address");
        if (backup_ == owner_) revert BadTerms("same address twice");
        if (opensAt_ <= block.timestamp || opensAt_ > block.timestamp + 36500 days) revert BadTerms("opening date");
        if (backup_ != address(0) && (backupAfterDays == 0 || backupAfterDays > 3650)) revert BadTerms("backup days");

        passport = passport_;
        owner = owner_;
        opensAt = opensAt_;
        backup = backup_;
        backupFrom = backup_ == address(0) ? 0 : opensAt_ + backupAfterDays * 1 days;
    }

    /// @notice Anyone can add coins by sending them to this address.
    receive() external payable {
        emit PutIn(msg.sender, msg.value);
    }

    /// @notice Take out all coins. They go to the address that calls.
    function takeCoins() external nonReentrant {
        _checkOpen();
        uint256 amount = address(this).balance;
        if (amount == 0) revert Empty();
        emit TakenOut(msg.sender, address(0), amount);
        Address.sendValue(payable(msg.sender), amount);
    }

    /// @notice Take out all of one token. It goes to the address that calls.
    function takeToken(address token) external nonReentrant {
        _checkOpen();
        uint256 amount = IERC20(token).balanceOf(address(this));
        if (amount == 0) revert Empty();
        emit TakenOut(msg.sender, token, amount);
        IERC20(token).safeTransfer(msg.sender, amount);
    }

    function _checkOpen() private view {
        if (backup != address(0) && msg.sender == backup) {
            if (block.timestamp < backupFrom) revert StillLocked(backupFrom);
        } else {
            if (msg.sender != owner) revert OnlyFor(owner);
            if (block.timestamp < opensAt) revert StillLocked(opensAt);
        }
    }
}

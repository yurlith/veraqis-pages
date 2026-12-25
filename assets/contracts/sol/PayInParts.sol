// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts@5.6.1/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts@5.6.1/utils/Address.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts@5.6.1/utils/ReentrancyGuard.sol";

/// @title Pay in parts: the whole sum waits in the contract and is released in equal parts
/// @notice A part becomes the recipient's on its date, or earlier if the payer approves it.
/// @dev Template pay-in-parts@1 by VERAQIS, https://veraqis.tech/contracts/builder/
contract PayInParts is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice SHA-256 of the description file this contract was made from.
    bytes32 public immutable passport;
    address public immutable payer;
    address public immutable recipient;
    /// @notice Zero means the network's own coin.
    address public immutable token;
    /// @notice In the smallest units of the coin or token.
    uint256 public immutable partAmount;
    uint256 public immutable parts;
    uint256 public immutable firstDate;
    uint256 public immutable everyDays;
    /// @notice May the payer stop the payments and take the unreleased parts back?
    bool public immutable payerCanStop;

    bool public funded;
    /// @notice Parts the payer has approved by hand.
    uint256 public approvedParts;
    /// @notice Not zero after a stop: the moment the schedule was frozen.
    uint256 public stoppedAt;
    uint256 public withdrawnByRecipient;
    /// @notice What the payer may take back after a stop.
    uint256 public refund;

    event Funded(uint256 amount);
    event Approved(uint256 approvedParts);
    event Stopped(address indexed by, uint256 releasedParts, uint256 refund);
    event Withdrawn(address indexed who, uint256 amount);

    error BadTerms(string reason);
    error OnlyFor(address who);
    error NotFunded();
    error AlreadyFunded();
    error AlreadyStopped();
    error StopNotAllowed();
    error AllPartsReleased();
    error WrongAmount(uint256 expected, uint256 received);
    error TooLate(uint256 allowedUntil);
    error NothingToWithdraw();

    constructor(
        bytes32 passport_,
        address payer_,
        address recipient_,
        address token_,
        uint8 tokenDecimals,
        uint256 partAmount_,
        uint256 parts_,
        uint256 firstDate_,
        uint256 everyDays_,
        bool payerCanStop_
    ) {
        if (payer_ == address(0) || recipient_ == address(0)) revert BadTerms("empty address");
        if (payer_ == recipient_) revert BadTerms("same address twice");
        if (partAmount_ == 0 || partAmount_ > type(uint128).max) revert BadTerms("part amount");
        if (parts_ == 0 || parts_ > 120) revert BadTerms("number of parts");
        if (firstDate_ <= block.timestamp || firstDate_ > block.timestamp + 3650 days) revert BadTerms("first date");
        if (everyDays_ == 0 || everyDays_ > 366) revert BadTerms("days between parts");
        if (token_ != address(0) && IERC20Metadata(token_).decimals() != tokenDecimals) revert BadTerms("token decimals");

        passport = passport_;
        payer = payer_;
        recipient = recipient_;
        token = token_;
        partAmount = partAmount_;
        parts = parts_;
        firstDate = firstDate_;
        everyDays = everyDays_;
        payerCanStop = payerCanStop_;
    }

    /// @notice Payer: put the whole sum into the contract, before the first date.
    function fund() external payable nonReentrant {
        _only(payer);
        if (funded) revert AlreadyFunded();
        if (block.timestamp >= firstDate) revert TooLate(firstDate - 1);
        funded = true;
        uint256 amount = partAmount * parts;
        emit Funded(amount);
        _takeIn(amount);
    }

    /// @notice Payer: release the next part now, without waiting for its date.
    function approveNextPart() external {
        _only(payer);
        _whileRunning();
        uint256 released = releasedParts();
        if (released == parts) revert AllPartsReleased();
        approvedParts = released + 1;
        emit Approved(approvedParts);
    }

    /// @notice Stop the payments. Released parts stay with the recipient, the rest goes back to the payer.
    /// @dev The recipient may always stop; the payer only if that was agreed.
    function stop() external {
        if (msg.sender != recipient) {
            _only(payer);
            if (!payerCanStop) revert StopNotAllowed();
        }
        _whileRunning();
        uint256 released = releasedParts();
        if (released == parts) revert AllPartsReleased();
        approvedParts = released;
        stoppedAt = block.timestamp;
        refund = (parts - released) * partAmount;
        emit Stopped(msg.sender, released, refund);
    }

    /// @notice Take your own money out: released parts for the recipient, the refund for the payer.
    function withdraw() external nonReentrant {
        uint256 amount;
        if (msg.sender == recipient) {
            amount = readyForRecipient();
            withdrawnByRecipient += amount;
        } else {
            _only(payer);
            amount = refund;
            refund = 0;
        }
        if (amount == 0) revert NothingToWithdraw();
        emit Withdrawn(msg.sender, amount);
        if (token == address(0)) Address.sendValue(payable(msg.sender), amount);
        else IERC20(token).safeTransfer(msg.sender, amount);
    }

    /// @notice How many parts already belong to the recipient.
    function releasedParts() public view returns (uint256) {
        if (!funded) return 0;
        if (stoppedAt != 0 || block.timestamp < firstDate) return approvedParts;
        uint256 byDate = (block.timestamp - firstDate) / (everyDays * 1 days) + 1;
        if (byDate > parts) byDate = parts;
        return byDate > approvedParts ? byDate : approvedParts;
    }

    /// @notice How much the recipient can withdraw right now.
    function readyForRecipient() public view returns (uint256) {
        return releasedParts() * partAmount - withdrawnByRecipient;
    }

    function _takeIn(uint256 amount) private {
        if (token == address(0)) {
            if (msg.value != amount) revert WrongAmount(amount, msg.value);
        } else {
            if (msg.value != 0) revert WrongAmount(0, msg.value);
            uint256 before = IERC20(token).balanceOf(address(this));
            IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
            uint256 received = IERC20(token).balanceOf(address(this)) - before;
            if (received != amount) revert WrongAmount(amount, received);
        }
    }

    function _only(address who) private view {
        if (msg.sender != who) revert OnlyFor(who);
    }

    function _whileRunning() private view {
        if (!funded) revert NotFunded();
        if (stoppedAt != 0) revert AlreadyStopped();
    }
}

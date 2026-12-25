// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts@5.6.1/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts@5.6.1/utils/Address.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts@5.6.1/utils/ReentrancyGuard.sol";

/// @title Safe deal: money for a job waits in the contract until the job is accepted
/// @notice The money can only go to the buyer or to the seller. Nobody can change the terms.
/// @dev Template safe-deal@1 by VERAQIS, https://veraqis.tech/contracts/builder/
contract SafeDeal is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Stage {
        WaitingForMoney,
        Paid,
        Delivered,
        Disputed,
        Closed
    }

    /// @notice SHA-256 of the description file this contract was made from.
    bytes32 public immutable passport;
    address public immutable buyer;
    address public immutable seller;
    /// @notice Decides a dispute. Zero means the deal has no arbiter.
    address public immutable arbiter;
    /// @notice Zero means the network's own coin.
    address public immutable token;
    /// @notice In the smallest units of the coin or token.
    uint256 public immutable price;
    uint256 public immutable deliverBy;
    uint256 public immutable reviewDays;
    uint256 public immutable decisionDays;
    /// @notice Share of the seller if a dispute ends without a decision: 0, 50 or 100.
    uint256 public immutable sellerPercentByDefault;

    Stage public stage;
    /// @notice While Delivered: last second to object. While Disputed: last second to decide.
    uint256 public waitUntil;
    /// @notice SHA-256 of the delivered work, as the seller stated it.
    bytes32 public workFingerprint;
    /// @notice Money that is ready to be withdrawn, by address.
    mapping(address who => uint256 amount) public owed;

    event Paid(uint256 amount);
    event Delivered(bytes32 workFingerprint, uint256 objectBefore);
    event Objected(uint256 decideBefore);
    event Closed(uint256 toBuyer, uint256 toSeller);
    event Withdrawn(address indexed who, uint256 amount);

    error BadTerms(string reason);
    error OnlyFor(address who);
    error WrongStage(Stage now_);
    error WrongAmount(uint256 expected, uint256 received);
    error TooEarly(uint256 allowedFrom);
    error TooLate(uint256 allowedUntil);
    error NothingToWithdraw();

    constructor(
        bytes32 passport_,
        address buyer_,
        address seller_,
        address arbiter_,
        address token_,
        uint8 tokenDecimals,
        uint256 price_,
        uint256 deliverBy_,
        uint256 reviewDays_,
        uint256 decisionDays_,
        uint256 sellerPercentByDefault_
    ) {
        if (buyer_ == address(0) || seller_ == address(0)) revert BadTerms("empty address");
        if (buyer_ == seller_ || arbiter_ == buyer_ || arbiter_ == seller_) revert BadTerms("same address twice");
        if (price_ == 0) revert BadTerms("price is zero");
        if (deliverBy_ <= block.timestamp || deliverBy_ > block.timestamp + 3650 days) revert BadTerms("delivery date");
        if (reviewDays_ == 0 || reviewDays_ > 90) revert BadTerms("review days");
        if (decisionDays_ == 0 || decisionDays_ > 180) revert BadTerms("decision days");
        if (sellerPercentByDefault_ > 100) revert BadTerms("percent");
        if (token_ != address(0) && IERC20Metadata(token_).decimals() != tokenDecimals) revert BadTerms("token decimals");

        passport = passport_;
        buyer = buyer_;
        seller = seller_;
        arbiter = arbiter_;
        token = token_;
        price = price_;
        deliverBy = deliverBy_;
        reviewDays = reviewDays_;
        decisionDays = decisionDays_;
        sellerPercentByDefault = sellerPercentByDefault_;
    }

    // ---------------------------------------------------------------- buyer

    /// @notice Buyer: put the full price into the contract.
    function pay() external payable nonReentrant {
        _only(buyer);
        _at(Stage.WaitingForMoney);
        if (block.timestamp > deliverBy) revert TooLate(deliverBy);
        stage = Stage.Paid;
        emit Paid(price);
        _takeIn(price);
    }

    /// @notice Buyer: accept the work. The whole price becomes the seller's.
    function accept() external {
        _only(buyer);
        _whileOpen();
        _close(price);
    }

    /// @notice Buyer: the work did not arrive in time, take the money back.
    function takeBack() external {
        _only(buyer);
        _at(Stage.Paid);
        if (block.timestamp <= deliverBy) revert TooEarly(deliverBy + 1);
        _close(0);
    }

    /// @notice Buyer: the work arrived but is not what was agreed.
    function objectToWork() external {
        _only(buyer);
        _at(Stage.Delivered);
        if (block.timestamp > waitUntil) revert TooLate(waitUntil);
        stage = Stage.Disputed;
        waitUntil = block.timestamp + decisionDays * 1 days;
        emit Objected(waitUntil);
    }

    // --------------------------------------------------------------- seller

    /// @notice Seller: say that the work is delivered and leave its fingerprint.
    function deliver(bytes32 fingerprint) external {
        _only(seller);
        _at(Stage.Paid);
        if (block.timestamp > deliverBy) revert TooLate(deliverBy);
        stage = Stage.Delivered;
        workFingerprint = fingerprint;
        waitUntil = block.timestamp + reviewDays * 1 days;
        emit Delivered(fingerprint, waitUntil);
    }

    /// @notice Seller: give the whole price back to the buyer.
    function giveBack() external {
        _only(seller);
        _whileOpen();
        _close(0);
    }

    /// @notice Seller: the buyer stayed silent through the review days, take the price.
    function claimAfterSilence() external {
        _only(seller);
        _at(Stage.Delivered);
        if (block.timestamp <= waitUntil) revert TooEarly(waitUntil + 1);
        _close(price);
    }

    // -------------------------------------------------------------- dispute

    /// @notice Arbiter: divide the price. `toSeller` goes to the seller, the rest to the buyer.
    function decide(uint256 toSeller) external {
        _only(arbiter);
        _at(Stage.Disputed);
        if (block.timestamp > waitUntil) revert TooLate(waitUntil);
        if (toSeller > price) revert WrongAmount(price, toSeller);
        _close(toSeller);
    }

    /// @notice Buyer or seller: nobody decided in time, divide the price by the agreed rule.
    function closeByDefault() external {
        if (msg.sender != buyer) _only(seller);
        _at(Stage.Disputed);
        if (block.timestamp <= waitUntil) revert TooEarly(waitUntil + 1);
        _close((price * sellerPercentByDefault) / 100);
    }

    // ---------------------------------------------------------------- money

    /// @notice Take your own money out. It always goes to the address that calls.
    function withdraw() external nonReentrant {
        uint256 amount = owed[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        owed[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
        if (token == address(0)) Address.sendValue(payable(msg.sender), amount);
        else IERC20(token).safeTransfer(msg.sender, amount);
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

    function _close(uint256 toSeller) private {
        uint256 toBuyer = price - toSeller;
        stage = Stage.Closed;
        owed[seller] = toSeller;
        owed[buyer] = toBuyer;
        emit Closed(toBuyer, toSeller);
    }

    // --------------------------------------------------------------- checks

    function _only(address who) private view {
        if (msg.sender != who) revert OnlyFor(who);
    }

    function _at(Stage expected) private view {
        if (stage != expected) revert WrongStage(stage);
    }

    function _whileOpen() private view {
        if (stage == Stage.WaitingForMoney || stage == Stage.Closed) revert WrongStage(stage);
    }
}

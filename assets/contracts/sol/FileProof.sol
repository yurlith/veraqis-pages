// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title File proof: a public list of file fingerprints with the time of the block
/// @notice Entries can only be added. Nobody can change or delete one, and the contract holds no money.
/// @dev Template file-proof@1 by VERAQIS, https://veraqis.tech/contracts/builder/
contract FileProof {
    struct First {
        address author;
        uint64 time;
    }

    /// @notice SHA-256 of the description file this contract was made from.
    bytes32 public immutable passport;
    /// @notice The only address that may add files. Zero means anyone may.
    address public immutable keeper;

    uint256 public constant MAX_AT_ONCE = 50;

    /// @notice When this author stamped this file. Zero means never.
    mapping(bytes32 file => mapping(address author => uint64 time)) public timeOf;
    /// @notice Who stamped this file first, and when.
    mapping(bytes32 file => First) public firstStamp;
    /// @notice How many stamps the contract holds.
    uint256 public total;

    event Stamped(bytes32 indexed file, address indexed author, uint64 time);

    error OnlyKeeper();
    error EmptyFingerprint();
    error NothingToStamp();
    error TooManyFiles(uint256 given, uint256 allowed);
    error AlreadyStamped(bytes32 file, uint64 time);

    constructor(bytes32 passport_, address keeper_) {
        passport = passport_;
        keeper = keeper_;
    }

    /// @notice Stamp one file. `file` is its SHA-256 fingerprint.
    function stamp(bytes32 file) external {
        _checkKeeper();
        _stamp(file);
    }

    /// @notice Stamp up to 50 files at once.
    function stampMany(bytes32[] calldata files) external {
        _checkKeeper();
        if (files.length == 0) revert NothingToStamp();
        if (files.length > MAX_AT_ONCE) revert TooManyFiles(files.length, MAX_AT_ONCE);
        for (uint256 i = 0; i < files.length; ++i) _stamp(files[i]);
    }

    function _checkKeeper() private view {
        if (keeper != address(0) && msg.sender != keeper) revert OnlyKeeper();
    }

    function _stamp(bytes32 file) private {
        if (file == bytes32(0)) revert EmptyFingerprint();
        uint64 before = timeOf[file][msg.sender];
        if (before != 0) revert AlreadyStamped(file, before);

        uint64 time = uint64(block.timestamp);
        timeOf[file][msg.sender] = time;
        if (firstStamp[file].time == 0) firstStamp[file] = First(msg.sender, time);
        ++total;
        emit Stamped(file, msg.sender, time);
    }
}

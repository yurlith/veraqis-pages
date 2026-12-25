// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ERC20} from "@openzeppelin/contracts@5.6.1/token/ERC20/ERC20.sol";

/// @title Fixed-supply token without an owner
/// @notice All tokens exist from the first second. Nobody can create more, freeze, tax or stop them.
/// @dev Template open-token@1 by VERAQIS, https://veraqis.tech/contracts/builder/
contract OpenToken is ERC20 {
    /// @notice SHA-256 of the description file this contract was made from.
    bytes32 public immutable passport;

    error BadTerms(string reason);

    constructor(
        bytes32 passport_,
        string memory name_,
        string memory symbol_,
        uint256 wholeTokens,
        address firstHolder
    ) ERC20(name_, symbol_) {
        if (bytes(name_).length == 0 || bytes(name_).length > 64) revert BadTerms("name");
        if (bytes(symbol_).length < 2 || bytes(symbol_).length > 11) revert BadTerms("symbol");
        if (wholeTokens == 0 || wholeTokens > 1e15) revert BadTerms("number of tokens");
        passport = passport_;
        _mint(firstHolder, wholeTokens * 1e18);
    }
}

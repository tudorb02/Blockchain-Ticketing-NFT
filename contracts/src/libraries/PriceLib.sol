// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PriceLib
/// @notice Calculele de preț ale platformei. Rezultatele se rotunjesc în jos.
library PriceLib {
    uint256 internal constant BPS = 10_000; // 100%, în sutimi de procent

    /// @notice Cel mai mare preț de revânzare permis, calculat mereu din prețul inițial.
    function maxResalePrice(uint256 originalPrice, uint16 maxResaleBps) internal pure returns (uint256) {
        return originalPrice * maxResaleBps / BPS;
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/// @title PriceLib
/// @notice Calculele de preț ale platformei. Rezultatele se rotunjesc în jos.
library PriceLib {
    uint256 internal constant BPS = 10_000; // 100%, în sutimi de procent

    /// @notice Cel mai mare preț de revânzare permis, calculat mereu din prețul inițial.
    function maxResalePrice(uint256 originalPrice, uint16 maxResaleBps) internal pure returns (uint256) {
        return originalPrice * maxResaleBps / BPS;
    }

    /// @notice Valoarea în cenți USD, după prețul ETH/USD de la Chainlink.
    /// @return usdCents valoarea, corectă doar dacă `ok` este true
    /// @return ok false dacă prețul lipsește sau este mai vechi de `maxAge` secunde
    function weiToUsdCents(AggregatorV3Interface feed, uint256 maxAge, uint256 weiAmount)
        internal
        view
        returns (uint256 usdCents, bool ok)
    {
        (, int256 answer,, uint256 updatedAt,) = feed.latestRoundData();
        if (answer <= 0 || updatedAt + maxAge < block.timestamp) return (0, false);
        return (weiAmount * uint256(answer) * 100 / (1 ether * 10 ** feed.decimals()), true);
    }
}

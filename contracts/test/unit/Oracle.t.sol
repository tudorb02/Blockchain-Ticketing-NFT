// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PlatformTestBase} from "../PlatformTestBase.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

contract OracleTest is PlatformTestBase {
    function test_ConvertsWeiToUsdCents() public view {
        // the test feed says 1 ETH = 3000 USD
        assertEq(platform.weiToUsdCents(1 ether), 300_000);
        assertEq(platform.weiToUsdCents(PRICE), 15_000);
        assertEq(platform.weiToUsdCents(1), 0);
    }

    function test_FollowsFeedPrice() public {
        priceFeed.updateAnswer(2_345.67e8);
        assertEq(platform.weiToUsdCents(1 ether), 234_567);
    }

    function test_RevertWhen_PriceTooOld() public {
        skip(MAX_PRICE_AGE);
        platform.weiToUsdCents(1 ether);

        skip(1);
        vm.expectRevert(ITicketPlatform.StalePrice.selector);
        platform.weiToUsdCents(1 ether);
    }

    function test_RevertWhen_PriceNotPositive() public {
        priceFeed.updateAnswer(0);
        vm.expectRevert(ITicketPlatform.StalePrice.selector);
        platform.weiToUsdCents(1 ether);

        priceFeed.updateAnswer(-1);
        vm.expectRevert(ITicketPlatform.StalePrice.selector);
        platform.weiToUsdCents(1 ether);
    }

    /// The price is only displayed: buying must work even when the feed is down.
    function test_BuyingDoesNotDependOnOracle() public {
        priceFeed.updateAnswer(0);
        uint256 eventId = _create(_params());
        assertEq(nft.ownerOf(_buy(ana, eventId)), ana);
    }
}

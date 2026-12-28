// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockV3Aggregator} from "@chainlink/contracts/src/v0.8/tests/MockV3Aggregator.sol";
import {TicketPlatform} from "../src/TicketPlatform.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ITicketPlatform} from "../src/interfaces/ITicketPlatform.sol";

/// Shared setup: a platform, an approved organizer and two funded buyers.
abstract contract PlatformTestBase is Test {
    uint256 internal constant PRICE = 0.05 ether;
    uint256 internal constant MAX_PRICE_AGE = 1 hours;

    ITicketPlatform internal platform;
    TicketNFT internal nft;
    MockV3Aggregator internal priceFeed;

    address internal organizer = makeAddr("organizer");
    address internal ana = makeAddr("ana");
    address internal bogdan = makeAddr("bogdan");

    function setUp() public virtual {
        priceFeed = new MockV3Aggregator(8, 3_000e8);
        platform = new TicketPlatform(priceFeed, MAX_PRICE_AGE);
        nft = TicketNFT(platform.nft());
        platform.setOrganizerApproval(organizer, true);
        vm.deal(ana, 10 ether);
        vm.deal(bogdan, 10 ether);
    }

    function _params() internal view returns (ITicketPlatform.CreateEventParams memory) {
        return ITicketPlatform.CreateEventParams({
            name: "Concert",
            metadataURI: "ipfs://concert",
            startsAt: uint64(block.timestamp + 1 days),
            endsAt: uint64(block.timestamp + 2 days),
            price: PRICE,
            capacity: 3,
            maxPerWallet: 2,
            maxResaleBps: 12_500
        });
    }

    function _create(ITicketPlatform.CreateEventParams memory p) internal returns (uint256) {
        vm.prank(organizer);
        return platform.createEvent(p);
    }

    function _buy(address buyer, uint256 eventId) internal returns (uint256) {
        vm.prank(buyer);
        return platform.buyTicket{value: PRICE}(eventId);
    }
}

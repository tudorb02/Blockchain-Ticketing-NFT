// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TicketPlatform} from "../../src/TicketPlatform.sol";
import {TicketNFT} from "../../src/TicketNFT.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

/// Creates events and buys tickets in random order, from several wallets.
contract SalesHandler is Test {
    TicketPlatform internal platform;

    constructor(TicketPlatform platform_) {
        platform = platform_;
    }

    function createEvent(uint256 price, uint32 capacity, uint32 maxPerWallet) external {
        platform.createEvent(
            ITicketPlatform.CreateEventParams({
                name: "Event",
                metadataURI: "",
                startsAt: uint64(block.timestamp + 1 days),
                endsAt: uint64(block.timestamp + 2 days),
                price: bound(price, 1, 10 ether),
                capacity: uint32(bound(capacity, 1, 5)),
                maxPerWallet: uint32(bound(maxPerWallet, 1, 3)),
                maxResaleBps: 12_500
            })
        );
    }

    function buy(uint256 eventSeed, uint256 buyerSeed) external {
        uint256 count = platform.eventCount();
        if (count == 0) return;
        uint256 eventId = bound(eventSeed, 1, count);
        ITicketPlatform.EventData memory e = platform.getEvent(eventId);
        address buyer = vm.addr(bound(buyerSeed, 1, 4));

        bool allowed = e.sold < e.capacity && platform.purchasedBy(eventId, buyer) < e.maxPerWallet;
        hoax(buyer, e.price);
        (bool ok,) = address(platform).call{value: e.price}(abi.encodeCall(platform.buyTicket, (eventId)));
        assertEq(ok, allowed);
    }
}

/// forge-config: default.invariant.runs = 64
/// forge-config: default.invariant.depth = 100
contract TicketSalesInvariantTest is Test {
    TicketPlatform internal platform;
    TicketNFT internal nft;

    function setUp() public {
        platform = new TicketPlatform();
        nft = TicketNFT(platform.nft());
        SalesHandler handler = new SalesHandler(platform);
        platform.setOrganizerApproval(address(handler), true);
        targetContract(address(handler));
    }

    function invariant_MoneyAndTicketsMatchSales() public view {
        uint256 owed;
        uint256 sold;
        for (uint256 id = 1; id <= platform.eventCount(); id++) {
            ITicketPlatform.EventData memory e = platform.getEvent(id);
            assertLe(e.sold, e.capacity);
            owed += e.price * e.sold;
            sold += e.sold;
        }
        assertEq(address(platform).balance, owed);
        assertEq(nft.totalSupply(), sold);
    }
}

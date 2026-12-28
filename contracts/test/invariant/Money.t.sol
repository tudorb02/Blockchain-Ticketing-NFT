// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockV3Aggregator} from "@chainlink/contracts/src/v0.8/tests/MockV3Aggregator.sol";
import {TicketPlatform} from "../../src/TicketPlatform.sol";
import {TicketNFT} from "../../src/TicketNFT.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

/// Uses the platform in random order, from several wallets. Every call is allowed by the rules,
/// so any revert is a bug and fails the run.
contract PlatformHandler is Test {
    uint256 internal constant BUYERS = 4;

    TicketPlatform internal immutable platform;
    TicketNFT internal immutable nft;

    constructor(TicketPlatform platform_) {
        platform = platform_;
        nft = TicketNFT(platform_.nft());
    }

    /// Index 0 is the organizer.
    function actor(uint256 index) public view returns (address) {
        return index == 0 ? address(this) : vm.addr(index);
    }

    function actorCount() external pure returns (uint256) {
        return BUYERS + 1;
    }

    receive() external payable {}

    function createEvent(uint256 price, uint32 capacity, uint32 maxPerWallet, uint16 bps, uint256 startsIn) external {
        uint256 startsAt = block.timestamp + bound(startsIn, 1 days, 4 days);
        platform.createEvent(
            ITicketPlatform.CreateEventParams({
                name: "Event",
                metadataURI: "",
                startsAt: uint64(startsAt),
                endsAt: uint64(startsAt + 1 days),
                price: bound(price, 1, 10 ether),
                capacity: uint32(bound(capacity, 1, 5)),
                maxPerWallet: uint32(bound(maxPerWallet, 1, 3)),
                maxResaleBps: uint16(bound(bps, 10_000, 12_500))
            })
        );
    }

    function buy(uint256 eventSeed, uint256 buyerSeed) external {
        (uint256 eventId, ITicketPlatform.EventData memory e) = _event(eventSeed);
        address buyer = vm.addr(bound(buyerSeed, 1, BUYERS));
        if (e.cancelled || block.timestamp >= e.startsAt || e.sold == e.capacity) return;
        if (platform.purchasedBy(eventId, buyer) == e.maxPerWallet) return;

        _pay(buyer, e.price);
        platform.buyTicket{value: e.price}(eventId);
    }

    function list(uint256 ticketSeed, uint256 price) external {
        (uint256 tokenId, ITicketPlatform.TicketInfo memory t, ITicketPlatform.EventData memory e) = _ticket(ticketSeed);
        if (e.cancelled || block.timestamp >= e.endsAt || t.used) return;

        price = bound(price, 1, platform.maxResalePrice(e.price, e.maxResaleBps));
        vm.prank(t.holder);
        platform.listTicket(tokenId, price);
    }

    function buyResale(uint256 ticketSeed, uint256 buyerSeed) external {
        (uint256 tokenId, ITicketPlatform.TicketInfo memory t, ITicketPlatform.EventData memory e) = _ticket(ticketSeed);
        address buyer = vm.addr(bound(buyerSeed, 1, BUYERS));
        if (e.cancelled || block.timestamp >= e.endsAt || t.listingPrice == 0 || buyer == t.holder) return;

        _pay(buyer, t.listingPrice);
        platform.buyResale{value: t.listingPrice}(tokenId);
    }

    function cancelEvent(uint256 eventSeed) external {
        if (eventSeed % 4 != 0) return; // keep most events alive
        (uint256 eventId, ITicketPlatform.EventData memory e) = _event(eventSeed / 4);
        if (e.cancelled || block.timestamp >= e.endsAt) return;
        platform.cancelEvent(eventId);
    }

    function claimRefund(uint256 ticketSeed) external {
        (uint256 tokenId, ITicketPlatform.TicketInfo memory t, ITicketPlatform.EventData memory e) = _ticket(ticketSeed);
        if (!e.cancelled || t.refunded) return;
        vm.prank(t.holder);
        platform.claimRefund(tokenId);
    }

    function claimProceeds(uint256 eventSeed) external {
        (uint256 eventId, ITicketPlatform.EventData memory e) = _event(eventSeed);
        if (e.cancelled || e.proceedsClaimed || block.timestamp < e.endsAt) return;
        platform.claimProceeds(eventId);
    }

    function withdraw(uint256 actorSeed) external {
        address account = actor(bound(actorSeed, 0, BUYERS));
        if (platform.pendingWithdrawals(account) == 0) return;
        vm.prank(account);
        platform.withdraw();
    }

    function passTime(uint256 time) external {
        skip(bound(time, 1 hours, 12 hours));
    }

    function _pay(address buyer, uint256 amount) private {
        vm.deal(buyer, buyer.balance + amount);
        vm.prank(buyer);
    }

    function _event(uint256 seed) private returns (uint256 eventId, ITicketPlatform.EventData memory) {
        if (platform.eventCount() == 0) this.createEvent(1 ether, 5, 3, 12_500, 2 days);
        eventId = bound(seed, 1, platform.eventCount());
        return (eventId, platform.getEvent(eventId));
    }

    function _ticket(uint256 seed)
        private
        returns (uint256 tokenId, ITicketPlatform.TicketInfo memory t, ITicketPlatform.EventData memory e)
    {
        if (nft.totalSupply() == 0) {
            this.createEvent(1 ether, 5, 3, 12_500, 2 days);
            uint256 eventId = platform.eventCount(); // read before `_pay`, which pranks only the next call
            _pay(vm.addr(1), 1 ether);
            platform.buyTicket{value: 1 ether}(eventId);
        }
        tokenId = bound(seed, 1, nft.totalSupply());
        t = platform.getTicket(tokenId);
        e = platform.getEvent(t.eventId);
    }
}

/// forge-config: default.invariant.runs = 64
/// forge-config: default.invariant.depth = 150
/// forge-config: default.invariant.fail-on-revert = true
contract MoneyInvariantTest is Test {
    TicketPlatform internal platform;
    TicketNFT internal nft;
    PlatformHandler internal handler;

    function setUp() public {
        platform = new TicketPlatform(new MockV3Aggregator(8, 3_000e8), 1 hours);
        nft = TicketNFT(platform.nft());
        handler = new PlatformHandler(platform);
        platform.setOrganizerApproval(address(handler), true);
        targetContract(address(handler));
    }

    /// The contract holds exactly what it still owes: nothing is missing and nothing is stuck.
    function invariant_BalanceEqualsDebt() public view {
        assertEq(address(platform).balance, _lockedInEvents() + _pending());
    }

    function invariant_TicketsMatchSales() public view {
        uint256 sold;
        for (uint256 id = 1; id <= platform.eventCount(); id++) {
            ITicketPlatform.EventData memory e = platform.getEvent(id);
            assertLe(e.sold, e.capacity);
            assertEq(platform.ticketsOfEvent(id).length, e.sold);
            assertFalse(e.cancelled && e.proceedsClaimed);
            sold += e.sold;
        }
        assertEq(nft.totalSupply(), sold);
    }

    /// After every random run, everybody claims what they are owed and the contract ends up empty.
    function afterInvariant() public {
        skip(10 days);
        for (uint256 id = 1; id <= platform.eventCount(); id++) {
            ITicketPlatform.EventData memory e = platform.getEvent(id);
            if (e.cancelled) _refundAll(id);
            else if (!e.proceedsClaimed) _as(address(handler), abi.encodeCall(platform.claimProceeds, (id)));
        }
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            address account = handler.actor(i);
            if (platform.pendingWithdrawals(account) > 0) _as(account, abi.encodeCall(platform.withdraw, ()));
        }
        assertEq(address(platform).balance, 0);
    }

    function _refundAll(uint256 eventId) private {
        uint256[] memory ids = platform.ticketsOfEvent(eventId);
        for (uint256 i = 0; i < ids.length; i++) {
            ITicketPlatform.TicketInfo memory t = platform.getTicket(ids[i]);
            if (!t.refunded) _as(t.holder, abi.encodeCall(platform.claimRefund, (ids[i])));
        }
    }

    function _as(address account, bytes memory data) private {
        vm.prank(account);
        (bool ok,) = address(platform).call(data);
        assertTrue(ok);
    }

    function _lockedInEvents() private view returns (uint256 locked) {
        for (uint256 id = 1; id <= platform.eventCount(); id++) {
            ITicketPlatform.EventData memory e = platform.getEvent(id);
            if (e.proceedsClaimed) continue;
            uint256[] memory ids = platform.ticketsOfEvent(id);
            for (uint256 i = 0; i < ids.length; i++) {
                if (!platform.getTicket(ids[i]).refunded) locked += e.price;
            }
        }
    }

    function _pending() private view returns (uint256 pending) {
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            pending += platform.pendingWithdrawals(handler.actor(i));
        }
    }
}

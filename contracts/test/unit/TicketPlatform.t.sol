// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {TicketPlatform} from "../../src/TicketPlatform.sol";
import {TicketNFT} from "../../src/TicketNFT.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

contract TicketPlatformTest is Test {
    uint256 internal constant PRICE = 0.05 ether;

    /// Called through the interface, so a signature that differs from it fails the tests.
    ITicketPlatform internal platform;
    TicketNFT internal nft;

    address internal organizer = makeAddr("organizer");
    address internal ana = makeAddr("ana");
    address internal bogdan = makeAddr("bogdan");

    function setUp() public {
        platform = ITicketPlatform(address(new TicketPlatform()));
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

    // ---- Organizers ----

    function test_OwnerApprovesAndRevokesOrganizer() public {
        vm.expectEmit(address(platform));
        emit ITicketPlatform.OrganizerApprovalChanged(ana, true);
        platform.setOrganizerApproval(ana, true);
        assertTrue(platform.isApprovedOrganizer(ana));

        platform.setOrganizerApproval(ana, false);
        assertFalse(platform.isApprovedOrganizer(ana));
    }

    function test_RevertWhen_NonOwnerApprovesOrganizer() public {
        vm.prank(ana);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, ana));
        platform.setOrganizerApproval(ana, true);
    }

    // ---- Creating events ----

    function test_CreateEventStoresEverything() public {
        ITicketPlatform.CreateEventParams memory p = _params();

        vm.expectEmit(address(platform));
        emit ITicketPlatform.EventCreated(1, organizer, p.name);
        uint256 eventId = _create(p);

        assertEq(eventId, 1); // 0 means "no event"
        assertEq(platform.eventCount(), 1);

        ITicketPlatform.EventData memory e = platform.getEvent(eventId);
        assertEq(e.name, p.name);
        assertEq(e.metadataURI, p.metadataURI);
        assertEq(e.organizer, organizer);
        assertEq(e.startsAt, p.startsAt);
        assertEq(e.endsAt, p.endsAt);
        assertEq(e.price, p.price);
        assertEq(e.capacity, p.capacity);
        assertEq(e.sold, 0);
        assertEq(e.maxPerWallet, p.maxPerWallet);
        assertEq(e.maxResaleBps, p.maxResaleBps);
        assertFalse(e.cancelled);
        assertFalse(e.proceedsClaimed);
    }

    function test_RevertWhen_OrganizerNotApproved() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.OrganizerNotApproved.selector);
        platform.createEvent(_params());
    }

    function test_RevertWhen_OrganizerApprovalRevoked() public {
        platform.setOrganizerApproval(organizer, false);
        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.OrganizerNotApproved.selector);
        platform.createEvent(_params());
    }

    function _expectInvalid(ITicketPlatform.CreateEventParams memory p) internal {
        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.InvalidEventParams.selector);
        platform.createEvent(p);
    }

    function test_RevertWhen_NameEmpty() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.name = "";
        _expectInvalid(p);
    }

    function test_RevertWhen_StartNotInFuture() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.startsAt = uint64(block.timestamp);
        _expectInvalid(p);
    }

    function test_RevertWhen_EndNotAfterStart() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.endsAt = p.startsAt;
        _expectInvalid(p);
    }

    function test_RevertWhen_PriceZero() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.price = 0;
        _expectInvalid(p);
    }

    function test_RevertWhen_CapacityZero() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.capacity = 0;
        _expectInvalid(p);
    }

    function test_RevertWhen_WalletLimitZero() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.maxPerWallet = 0;
        _expectInvalid(p);
    }

    function test_ResaleCapAcceptsOnly100To125Percent() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.maxResaleBps = 9_999;
        _expectInvalid(p);
        p.maxResaleBps = 12_501;
        _expectInvalid(p);

        p.maxResaleBps = 10_000;
        _create(p);
        p.maxResaleBps = 12_500;
        _create(p);
        assertEq(platform.eventCount(), 2);
    }

    function test_RevertWhen_ReadingUnknownEvent() public {
        vm.expectRevert(ITicketPlatform.EventNotFound.selector);
        platform.getEvent(1);
    }

    // ---- Buying ----

    function test_BuyMintsTicketAndKeepsMoneyInContract() public {
        uint256 eventId = _create(_params());

        vm.expectEmit(address(platform));
        emit ITicketPlatform.TicketSold(eventId, 1, ana, PRICE);
        uint256 tokenId = _buy(ana, eventId);

        assertEq(nft.ownerOf(tokenId), ana);
        assertEq(nft.eventOf(tokenId), eventId);
        assertEq(nft.tokenURI(tokenId), "ipfs://concert");
        assertEq(platform.getEvent(eventId).sold, 1);
        assertEq(platform.purchasedBy(eventId, ana), 1);
        assertEq(address(platform).balance, PRICE);
        assertEq(ana.balance, 10 ether - PRICE);
        assertEq(organizer.balance, 0);
    }

    function test_RevertWhen_BuyingForUnknownEvent() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.EventNotFound.selector);
        platform.buyTicket{value: PRICE}(1);
    }

    function testFuzz_RevertWhen_WrongPayment(uint256 sent) public {
        sent = bound(sent, 0, 10 ether);
        vm.assume(sent != PRICE);
        uint256 eventId = _create(_params());

        vm.prank(ana);
        vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.WrongPayment.selector, PRICE, sent));
        platform.buyTicket{value: sent}(eventId);
    }

    function test_SalesCloseExactlyAtStart() public {
        uint256 eventId = _create(_params());
        uint256 startsAt = platform.getEvent(eventId).startsAt;

        vm.warp(startsAt - 1);
        _buy(ana, eventId);

        vm.warp(startsAt);
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.SalesClosed.selector);
        platform.buyTicket{value: PRICE}(eventId);
    }

    function test_RevertWhen_SoldOut() public {
        uint256 eventId = _create(_params());
        _buy(ana, eventId);
        _buy(ana, eventId);
        _buy(bogdan, eventId);

        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.SoldOut.selector);
        platform.buyTicket{value: PRICE}(eventId);
    }

    function test_WalletLimitIsPerEvent() public {
        uint256 first = _create(_params());
        uint256 second = _create(_params());
        _buy(ana, first);
        _buy(ana, first);

        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.WalletLimitReached.selector);
        platform.buyTicket{value: PRICE}(first);

        _buy(ana, second);
        assertEq(platform.purchasedBy(second, ana), 1);
    }
}

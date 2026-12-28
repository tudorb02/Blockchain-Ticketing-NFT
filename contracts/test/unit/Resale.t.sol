// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PlatformTestBase} from "../PlatformTestBase.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

contract ResaleTest is PlatformTestBase {
    uint256 internal constant MAX_PRICE = 0.0625 ether; // 125% of PRICE

    uint256 internal eventId;
    uint256 internal tokenId;

    function setUp() public override {
        super.setUp();
        eventId = _create(_params());
        tokenId = _buy(ana, eventId);
    }

    function _list(uint256 price) internal {
        vm.prank(ana);
        platform.listTicket(tokenId, price);
    }

    // ---- Listing ----

    function test_ListKeepsTicketWithSeller() public {
        vm.expectEmit(address(platform));
        emit ITicketPlatform.TicketListed(eventId, tokenId, ana, MAX_PRICE);
        _list(MAX_PRICE);

        ITicketPlatform.TicketInfo memory t = platform.getTicket(tokenId);
        assertEq(t.eventId, eventId);
        assertEq(t.holder, ana);
        assertEq(t.listingPrice, MAX_PRICE);
        assertFalse(t.used);
        assertFalse(t.refunded);
    }

    function testFuzz_PriceCapIsEnforced(uint256 price) public {
        if (price == 0 || price > MAX_PRICE) {
            vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.InvalidResalePrice.selector, MAX_PRICE));
        }
        _list(price);
    }

    function test_CapIsTheOneChosenByTheOrganizer() public {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.maxResaleBps = 10_000;
        uint256 id = _buy(ana, _create(p));

        vm.startPrank(ana);
        vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.InvalidResalePrice.selector, PRICE));
        platform.listTicket(id, PRICE + 1);
        platform.listTicket(id, PRICE);
        vm.stopPrank();
    }

    function test_ListAgainChangesPrice() public {
        _list(MAX_PRICE);
        _list(PRICE);
        assertEq(platform.getTicket(tokenId).listingPrice, PRICE);
    }

    function test_RevertWhen_ListingWithoutHoldingTicket() public {
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.NotTicketHolder.selector);
        platform.listTicket(tokenId, PRICE);
    }

    function test_RevertWhen_ListingUnknownTicket() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.TicketNotFound.selector);
        platform.listTicket(99, PRICE);
    }

    function test_ListingAndBuyingCloseExactlyAtEnd() public {
        uint256 endsAt = platform.getEvent(eventId).endsAt;
        vm.warp(endsAt - 1);
        _list(PRICE);

        vm.warp(endsAt);
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.EventHasEnded.selector);
        platform.listTicket(tokenId, PRICE);
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.EventHasEnded.selector);
        platform.buyResale{value: PRICE}(tokenId);
    }

    function test_CancelListing() public {
        _list(PRICE);

        vm.expectEmit(address(platform));
        emit ITicketPlatform.ListingCancelled(eventId, tokenId);
        vm.prank(ana);
        platform.cancelListing(tokenId);

        assertEq(platform.getTicket(tokenId).listingPrice, 0);
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.NotListed.selector);
        platform.buyResale{value: PRICE}(tokenId);
    }

    function test_RevertWhen_CancellingListing() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.NotListed.selector);
        platform.cancelListing(tokenId);

        _list(PRICE);
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.NotTicketHolder.selector);
        platform.cancelListing(tokenId);
    }

    // ---- Buying a listed ticket ----

    function test_BuyResaleMovesTicketAndCreditsSeller() public {
        _list(MAX_PRICE);
        uint256 anaBefore = ana.balance;

        vm.expectEmit(address(platform));
        emit ITicketPlatform.TicketResold(eventId, tokenId, ana, bogdan, MAX_PRICE);
        vm.prank(bogdan);
        platform.buyResale{value: MAX_PRICE}(tokenId);

        assertEq(nft.ownerOf(tokenId), bogdan);
        assertEq(platform.getTicket(tokenId).listingPrice, 0);
        assertEq(platform.pendingWithdrawals(ana), MAX_PRICE);
        assertEq(ana.balance, anaBefore); // paid only when she withdraws
        assertEq(address(platform).balance, PRICE + MAX_PRICE);
        assertEq(platform.getEvent(eventId).sold, 1);
    }

    function testFuzz_RevertWhen_WrongResalePayment(uint256 sent) public {
        sent = bound(sent, 0, 10 ether);
        vm.assume(sent != MAX_PRICE);
        _list(MAX_PRICE);

        vm.prank(bogdan);
        vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.WrongPayment.selector, MAX_PRICE, sent));
        platform.buyResale{value: sent}(tokenId);
    }

    function test_RevertWhen_BuyingOwnTicket() public {
        _list(PRICE);
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.CannotBuyOwnTicket.selector);
        platform.buyResale{value: PRICE}(tokenId);
    }

    function test_RevertWhen_BuyingUnknownTicket() public {
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.TicketNotFound.selector);
        platform.buyResale{value: PRICE}(99);
    }

    /// The cap is computed from the initial price, so it does not grow with each resale.
    function test_CapDoesNotGrowAfterResale() public {
        _list(MAX_PRICE);
        vm.startPrank(bogdan);
        platform.buyResale{value: MAX_PRICE}(tokenId);
        vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.InvalidResalePrice.selector, MAX_PRICE));
        platform.listTicket(tokenId, MAX_PRICE + 1);
        vm.stopPrank();
    }

    function test_MaxResalePriceRoundsDown() public view {
        assertEq(platform.maxResalePrice(PRICE, 12_500), MAX_PRICE);
        assertEq(platform.maxResalePrice(3, 12_500), 3); // 3.75
        assertEq(platform.maxResalePrice(PRICE, 10_000), PRICE);
    }

    function test_TicketsOfEvent() public {
        uint256 other = _create(_params());
        uint256 second = _buy(bogdan, eventId);
        _buy(bogdan, other);

        uint256[] memory ids = platform.ticketsOfEvent(eventId);
        assertEq(ids.length, 2);
        assertEq(ids[0], tokenId);
        assertEq(ids[1], second);
    }

    // ---- Withdrawing ----

    function test_SellerWithdrawsOnce() public {
        _list(PRICE);
        vm.prank(bogdan);
        platform.buyResale{value: PRICE}(tokenId);
        uint256 anaBefore = ana.balance;

        vm.expectEmit(address(platform));
        emit ITicketPlatform.Withdrawn(ana, PRICE);
        vm.prank(ana);
        platform.withdraw();

        assertEq(ana.balance, anaBefore + PRICE);
        assertEq(platform.pendingWithdrawals(ana), 0);
        assertEq(address(platform).balance, PRICE); // the initial sale stays locked

        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.NothingToWithdraw.selector);
        platform.withdraw();
    }
}

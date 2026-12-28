// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PlatformTestBase} from "../PlatformTestBase.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

contract CancellationTest is PlatformTestBase {
    uint256 internal constant RESALE_PRICE = 0.06 ether;

    uint256 internal eventId;
    uint256 internal tokenId;

    function setUp() public override {
        super.setUp();
        eventId = _create(_params());
        tokenId = _buy(ana, eventId);
    }

    function _cancel() internal {
        vm.prank(organizer);
        platform.cancelEvent(eventId);
    }

    function _resellToBogdan() internal {
        vm.prank(ana);
        platform.listTicket(tokenId, RESALE_PRICE);
        vm.prank(bogdan);
        platform.buyResale{value: RESALE_PRICE}(tokenId);
    }

    // ---- Cancelling ----

    function test_CancelEvent() public {
        vm.expectEmit(address(platform));
        emit ITicketPlatform.EventCancelled(eventId);
        _cancel();
        assertTrue(platform.getEvent(eventId).cancelled);

        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.EventIsCancelled.selector);
        platform.cancelEvent(eventId);
    }

    function test_RevertWhen_CancellingSomeoneElsesEvent() public {
        address other = makeAddr("other organizer");
        platform.setOrganizerApproval(other, true);

        vm.prank(other);
        vm.expectRevert(ITicketPlatform.NotOrganizer.selector);
        platform.cancelEvent(eventId);
    }

    function test_RevertWhen_CancellingUnknownEvent() public {
        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.EventNotFound.selector);
        platform.cancelEvent(99);
    }

    /// Revoking the approval must not leave buyers of existing events without refunds.
    function test_RevokedOrganizerCanStillCancel() public {
        platform.setOrganizerApproval(organizer, false);
        _cancel();
        assertTrue(platform.getEvent(eventId).cancelled);
    }

    /// At every moment the organizer can either cancel or take the money, never both.
    function test_CancelStopsExactlyWhenProceedsOpen() public {
        uint256 endsAt = platform.getEvent(eventId).endsAt;

        vm.warp(endsAt - 1);
        vm.startPrank(organizer);
        vm.expectRevert(ITicketPlatform.EventNotEnded.selector);
        platform.claimProceeds(eventId);

        vm.warp(endsAt);
        vm.expectRevert(ITicketPlatform.EventHasEnded.selector);
        platform.cancelEvent(eventId);
        platform.claimProceeds(eventId);
        vm.stopPrank();
    }

    function test_CancelStopsAllSales() public {
        vm.prank(ana);
        platform.listTicket(tokenId, PRICE);
        _cancel();

        vm.startPrank(bogdan);
        vm.expectRevert(ITicketPlatform.EventIsCancelled.selector);
        platform.buyTicket{value: PRICE}(eventId);
        vm.expectRevert(ITicketPlatform.EventIsCancelled.selector);
        platform.buyResale{value: PRICE}(tokenId);
        vm.stopPrank();

        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.EventIsCancelled.selector);
        platform.listTicket(tokenId, PRICE);
    }

    // ---- Refunds ----

    function test_RefundReturnsInitialPrice() public {
        _cancel();

        vm.expectEmit(address(platform));
        emit ITicketPlatform.RefundClaimed(eventId, tokenId, ana, PRICE);
        vm.startPrank(ana);
        platform.claimRefund(tokenId);
        assertTrue(platform.getTicket(tokenId).refunded);
        platform.withdraw();
        vm.stopPrank();

        assertEq(ana.balance, 10 ether);
        assertEq(address(platform).balance, 0);
    }

    /// The buyer of a resold ticket gets the initial price; the seller keeps the resale money.
    function test_RefundAfterResaleGoesToCurrentHolder() public {
        _resellToBogdan();
        _cancel();

        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.NotTicketHolder.selector);
        platform.claimRefund(tokenId);

        vm.startPrank(bogdan);
        platform.claimRefund(tokenId);
        platform.withdraw();
        vm.stopPrank();
        vm.prank(ana);
        platform.withdraw();

        assertEq(bogdan.balance, 10 ether - RESALE_PRICE + PRICE);
        assertEq(ana.balance, 10 ether - PRICE + RESALE_PRICE);
        assertEq(address(platform).balance, 0);
    }

    function test_RevertWhen_RefundingTwice() public {
        _cancel();
        vm.startPrank(ana);
        platform.claimRefund(tokenId);
        vm.expectRevert(ITicketPlatform.AlreadyRefunded.selector);
        platform.claimRefund(tokenId);
        vm.stopPrank();
    }

    function test_RevertWhen_RefundingActiveEvent() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.EventNotCancelled.selector);
        platform.claimRefund(tokenId);
    }

    function test_RevertWhen_RefundingUnknownTicket() public {
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.TicketNotFound.selector);
        platform.claimRefund(99);
    }

    // ---- Proceeds ----

    function test_OrganizerGetsInitialSalesAfterEnd() public {
        _buy(bogdan, eventId);
        _resellToBogdan();
        vm.warp(platform.getEvent(eventId).endsAt);

        vm.expectEmit(address(platform));
        emit ITicketPlatform.ProceedsClaimed(eventId, organizer, 2 * PRICE);
        vm.startPrank(organizer);
        platform.claimProceeds(eventId);
        assertTrue(platform.getEvent(eventId).proceedsClaimed);
        platform.withdraw();
        assertEq(organizer.balance, 2 * PRICE);

        vm.expectRevert(ITicketPlatform.AlreadyClaimed.selector);
        platform.claimProceeds(eventId);
        vm.stopPrank();

        assertEq(address(platform).balance, RESALE_PRICE); // still owed to Ana
    }

    function test_RevertWhen_ClaimingProceedsOfCancelledEvent() public {
        _cancel();
        vm.warp(platform.getEvent(eventId).endsAt);
        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.EventIsCancelled.selector);
        platform.claimProceeds(eventId);
    }

    function test_RevertWhen_ClaimingSomeoneElsesProceeds() public {
        vm.warp(platform.getEvent(eventId).endsAt);
        vm.prank(ana);
        vm.expectRevert(ITicketPlatform.NotOrganizer.selector);
        platform.claimProceeds(eventId);
    }
}

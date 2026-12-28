// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PlatformTestBase} from "../PlatformTestBase.sol";
import {TicketPlatform} from "../../src/TicketPlatform.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

contract CheckInTest is PlatformTestBase {
    uint256 internal eventId;
    uint256 internal tokenId;
    address internal holder;
    uint256 internal holderKey;

    function setUp() public override {
        super.setUp();
        (holder, holderKey) = makeAddrAndKey("holder");
        vm.deal(holder, 1 ether);
        eventId = _create(_params());
        tokenId = _buy(holder, eventId);
        vm.warp(platform.getEvent(eventId).startsAt - 1 hours);
    }

    /// Builds the EIP-712 message by hand, exactly as the web app and the wallet do.
    function _sign(uint256 key, address verifyingContract, uint256 chainId, uint256 id, uint256 deadline)
        internal
        pure
        returns (bytes memory)
    {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("TicketPlatform"),
                keccak256("1"),
                chainId,
                verifyingContract
            )
        );
        bytes32 message = keccak256(abi.encode(keccak256("CheckIn(uint256 tokenId,uint256 deadline)"), id, deadline));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, message)));
        return abi.encodePacked(r, s, v);
    }

    function _sign(uint256 deadline) internal view returns (bytes memory) {
        return _sign(holderKey, address(platform), block.chainid, tokenId, deadline);
    }

    function _expect(ITicketPlatform.CheckInStatus status, uint256 id, uint256 deadline, bytes memory signature)
        internal
    {
        assertEq(uint256(platform.verifyCheckIn(id, deadline, signature)), uint256(status));
        vm.prank(organizer);
        vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.CheckInRejected.selector, status));
        platform.checkIn(id, deadline, signature);
    }

    function test_CheckInMarksTicketUsed() public {
        uint256 deadline = block.timestamp + 2 minutes;
        bytes memory signature = _sign(deadline);
        assertEq(uint256(platform.verifyCheckIn(tokenId, deadline, signature)), 0);

        vm.expectEmit(address(platform));
        emit ITicketPlatform.CheckedIn(eventId, tokenId, holder);
        vm.prank(organizer);
        platform.checkIn(tokenId, deadline, signature);

        assertTrue(platform.getTicket(tokenId).used);
        assertEq(nft.ownerOf(tokenId), holder); // kept as a souvenir
    }

    function test_RevertWhen_SecondEntry() public {
        uint256 deadline = block.timestamp + 2 minutes;
        vm.prank(organizer);
        platform.checkIn(tokenId, deadline, _sign(deadline));

        _expect(ITicketPlatform.CheckInStatus.AlreadyUsed, tokenId, deadline, _sign(deadline));
        _expect(ITicketPlatform.CheckInStatus.AlreadyUsed, tokenId, deadline + 1, _sign(deadline + 1));
    }

    function test_RevertWhen_CallerIsNotTheOrganizer() public {
        uint256 deadline = block.timestamp + 2 minutes;
        vm.prank(holder);
        vm.expectRevert(ITicketPlatform.NotOrganizer.selector);
        platform.checkIn(tokenId, deadline, _sign(deadline));
    }

    /// Losing the approval stops new events, not the ones already sold.
    function test_RevokedOrganizerCanFinishTheEvent() public {
        platform.setOrganizerApproval(organizer, false);
        uint256 deadline = block.timestamp + 2 minutes;

        vm.startPrank(organizer);
        platform.checkIn(tokenId, deadline, _sign(deadline));
        vm.warp(platform.getEvent(eventId).endsAt);
        platform.claimProceeds(eventId);
        vm.stopPrank();

        assertTrue(platform.getTicket(tokenId).used);
        assertEq(platform.pendingWithdrawals(organizer), PRICE);
    }

    function test_UnknownTicket() public {
        uint256 deadline = block.timestamp + 2 minutes;
        assertEq(uint256(platform.verifyCheckIn(99, deadline, "")), 1);
        vm.prank(organizer);
        vm.expectRevert(ITicketPlatform.TicketNotFound.selector);
        platform.checkIn(99, deadline, "");
    }

    function test_RevertWhen_EventCancelled() public {
        uint256 deadline = block.timestamp + 2 minutes;
        vm.prank(organizer);
        platform.cancelEvent(eventId);
        _expect(ITicketPlatform.CheckInStatus.EventCancelled, tokenId, deadline, _sign(deadline));
    }

    function test_EntryOpensTwoHoursBeforeStartAndClosesAtEnd() public {
        ITicketPlatform.EventData memory e = platform.getEvent(eventId);

        vm.warp(e.startsAt - 2 hours - 1);
        uint256 deadline = block.timestamp + 1 minutes;
        _expect(ITicketPlatform.CheckInStatus.NotOpenYet, tokenId, deadline, _sign(deadline));
        vm.warp(e.startsAt - 2 hours);
        assertEq(uint256(platform.verifyCheckIn(tokenId, deadline, _sign(deadline))), 0);

        vm.warp(e.endsAt - 1);
        deadline = block.timestamp + 1 minutes;
        assertEq(uint256(platform.verifyCheckIn(tokenId, deadline, _sign(deadline))), 0);
        vm.warp(e.endsAt);
        _expect(ITicketPlatform.CheckInStatus.EventEnded, tokenId, deadline, _sign(deadline));
    }

    function test_DeadlineBounds() public {
        uint256 now_ = block.timestamp;
        assertEq(uint256(platform.verifyCheckIn(tokenId, now_, _sign(now_))), 0);
        assertEq(uint256(platform.verifyCheckIn(tokenId, now_ + 3 minutes, _sign(now_ + 3 minutes))), 0);

        _expect(ITicketPlatform.CheckInStatus.InvalidDeadline, tokenId, now_ - 1, _sign(now_ - 1));
        uint256 tooFar = now_ + 3 minutes + 1;
        _expect(ITicketPlatform.CheckInStatus.InvalidDeadline, tokenId, tooFar, _sign(tooFar));
        _expect(ITicketPlatform.CheckInStatus.InvalidDeadline, tokenId, type(uint256).max, _sign(type(uint256).max));
    }

    function test_SignatureOfFormerHolderIsRejected() public {
        uint256 deadline = block.timestamp + 2 minutes;
        bytes memory signature = _sign(deadline);

        vm.prank(holder);
        platform.listTicket(tokenId, PRICE);
        vm.prank(bogdan);
        platform.buyResale{value: PRICE}(tokenId);

        _expect(ITicketPlatform.CheckInStatus.WrongSigner, tokenId, deadline, signature);
    }

    /// Each field of the signed message matters: changing any of them invalidates the signature.
    function test_SignatureIsBoundToEveryField() public {
        uint256 deadline = block.timestamp + 2 minutes;
        uint256 second = _buy(holder, eventId);
        address otherPlatform = address(new TicketPlatform(priceFeed, MAX_PRICE_AGE));
        ITicketPlatform.CheckInStatus wrong = ITicketPlatform.CheckInStatus.WrongSigner;

        _expect(wrong, second, deadline, _sign(deadline));
        _expect(wrong, tokenId, deadline + 1, _sign(deadline));
        _expect(wrong, tokenId, deadline, _sign(holderKey, address(platform), 1, tokenId, deadline));
        _expect(wrong, tokenId, deadline, _sign(holderKey, otherPlatform, block.chainid, tokenId, deadline));
    }

    function testFuzz_OtherKeysAreRejected(uint256 key) public {
        key = boundPrivateKey(key);
        vm.assume(key != holderKey);
        uint256 deadline = block.timestamp + 2 minutes;
        bytes memory signature = _sign(key, address(platform), block.chainid, tokenId, deadline);
        _expect(ITicketPlatform.CheckInStatus.WrongSigner, tokenId, deadline, signature);
    }

    /// Garbage from the scanner must give an answer, not an unexplained revert.
    function testFuzz_MalformedSignatureIsRejected(bytes memory signature) public {
        _expect(ITicketPlatform.CheckInStatus.WrongSigner, tokenId, block.timestamp + 1 minutes, signature);
    }

    function test_UsedTicketCannotBeSold() public {
        vm.prank(holder);
        platform.listTicket(tokenId, PRICE);
        uint256 deadline = block.timestamp + 2 minutes;
        vm.prank(organizer);
        platform.checkIn(tokenId, deadline, _sign(deadline));

        assertEq(platform.getTicket(tokenId).listingPrice, 0); // the entry removes the listing
        vm.prank(bogdan);
        vm.expectRevert(ITicketPlatform.NotListed.selector);
        platform.buyResale{value: PRICE}(tokenId);
        vm.prank(holder);
        vm.expectRevert(ITicketPlatform.TicketAlreadyUsed.selector);
        platform.listTicket(tokenId, PRICE);
    }

    function test_UsedTicketIsRefundedIfEventIsCancelled() public {
        uint256 deadline = block.timestamp + 2 minutes;
        vm.startPrank(organizer);
        platform.checkIn(tokenId, deadline, _sign(deadline));
        platform.cancelEvent(eventId);
        vm.stopPrank();

        vm.prank(holder);
        platform.claimRefund(tokenId);
        assertEq(platform.pendingWithdrawals(holder), PRICE);
    }
}

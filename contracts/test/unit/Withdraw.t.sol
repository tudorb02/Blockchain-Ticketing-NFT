// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PlatformTestBase} from "../PlatformTestBase.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

/// A seller that calls `withdraw` again while it is being paid.
contract ReentrantSeller {
    ITicketPlatform internal immutable platform;
    bool public reentryBlocked;
    uint256 public received;

    constructor(ITicketPlatform platform_) payable {
        platform = platform_;
    }

    function buyAndList(uint256 eventId, uint256 price) external returns (uint256 tokenId) {
        tokenId = platform.buyTicket{value: price}(eventId);
        platform.listTicket(tokenId, price);
    }

    function attack() external {
        platform.withdraw();
    }

    receive() external payable {
        received += msg.value;
        try platform.withdraw() {}
        catch {
            reentryBlocked = true;
        }
    }
}

/// A seller that cannot receive ETH.
contract RejectingSeller {
    ITicketPlatform internal immutable platform;

    constructor(ITicketPlatform platform_) payable {
        platform = platform_;
    }

    function buyAndList(uint256 eventId, uint256 price) external returns (uint256 tokenId) {
        tokenId = platform.buyTicket{value: price}(eventId);
        platform.listTicket(tokenId, price);
    }

    function withdraw() external {
        platform.withdraw();
    }
}

contract WithdrawTest is PlatformTestBase {
    function test_ReentrancyGetsPaidOnlyOnce() public {
        uint256 eventId = _create(_params());
        ReentrantSeller attacker = new ReentrantSeller{value: PRICE}(platform);
        uint256 tokenId = attacker.buyAndList(eventId, PRICE);
        vm.prank(bogdan);
        platform.buyResale{value: PRICE}(tokenId);
        assertEq(address(platform).balance, 2 * PRICE); // enough to steal from

        attacker.attack();

        assertTrue(attacker.reentryBlocked());
        assertEq(attacker.received(), PRICE);
        assertEq(address(platform).balance, PRICE);
    }

    function test_RejectingSellerBlocksOnlyItself() public {
        uint256 eventId = _create(_params());
        RejectingSeller seller = new RejectingSeller{value: PRICE}(platform);
        uint256 tokenId = seller.buyAndList(eventId, PRICE);

        vm.prank(bogdan);
        platform.buyResale{value: PRICE}(tokenId); // the sale still works
        assertEq(nft.ownerOf(tokenId), bogdan);

        vm.expectRevert(ITicketPlatform.TransferFailed.selector);
        seller.withdraw();
        assertEq(platform.pendingWithdrawals(address(seller)), PRICE); // the money is not lost
    }
}

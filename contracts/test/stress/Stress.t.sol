// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {console} from "forge-std/console.sol";
import {PlatformTestBase} from "../PlatformTestBase.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";

/// Volumes far above the unit tests. Everything is deterministic, so a failure always reproduces.
contract StressTest is PlatformTestBase {
    uint256 internal constant FUNDS = 1 ether;
    uint256 internal constant RESALE_PRICE = 0.06 ether;

    struct Gas {
        uint256 buyTicket;
        uint256 buyResale;
        uint256 claimRefund;
        uint256 withdraw;
    }

    function test_ThousandTicketsSoldResoldAndRefunded() public {
        uint256 tickets = 1000;
        uint256 wallets = 500; // two tickets each
        uint256 eventId = _createBig(tickets);

        for (uint256 i = 0; i < tickets; i++) {
            assertEq(_buy(_wallet(i % wallets), eventId), i + 1);
        }
        vm.expectRevert(ITicketPlatform.SoldOut.selector);
        _buy(_wallet(tickets), eventId);

        for (uint256 id = 1; id <= tickets; id++) {
            _resell(id, _wallet((id - 1) % wallets), _wallet(wallets + (id - 1) % wallets), RESALE_PRICE);
        }
        assertEq(address(platform).balance, tickets * (PRICE + RESALE_PRICE));

        vm.prank(organizer);
        platform.cancelEvent(eventId);
        for (uint256 id = 1; id <= tickets; id++) {
            vm.prank(nft.ownerOf(id));
            platform.claimRefund(id);
        }

        for (uint256 i = 0; i < wallets; i++) {
            address seller = _wallet(i);
            address holder = _wallet(wallets + i);
            _withdraw(seller);
            _withdraw(holder);
            assertEq(seller.balance, FUNDS + 2 * (RESALE_PRICE - PRICE));
            assertEq(holder.balance, FUNDS - 2 * (RESALE_PRICE - PRICE));
        }
        assertEq(address(platform).balance, 0);
    }

    /// 500 events with different prices, sold interleaved to the same wallets. Even ones are cancelled.
    function test_ManyEventsDoNotMixMoneyOrTickets() public {
        uint256 events = 500;
        uint256 rounds = 3;
        ITicketPlatform.CreateEventParams memory p = _params();
        for (uint256 id = 1; id <= events; id++) {
            p.price = _priceOf(id);
            assertEq(_create(p), id);
        }

        for (uint256 round = 0; round < rounds; round++) {
            address buyer = _wallet(round);
            vm.deal(buyer, 1000 ether);
            for (uint256 id = 1; id <= events; id++) {
                vm.prank(buyer);
                platform.buyTicket{value: _priceOf(id)}(id);
            }
        }

        uint256 refunds; // owed to each buyer, who has one ticket at every event
        uint256 proceeds;
        for (uint256 id = 1; id <= events; id++) {
            if (id % 2 == 0) {
                vm.prank(organizer);
                platform.cancelEvent(id);
                refunds += _priceOf(id);
            } else {
                proceeds += rounds * _priceOf(id);
            }
        }

        for (uint256 id = 1; id <= events; id++) {
            assertEq(platform.getEvent(id).cancelled, id % 2 == 0);
            uint256[] memory tickets = platform.ticketsOfEvent(id);
            assertEq(tickets.length, rounds);
            for (uint256 round = 0; round < rounds; round++) {
                assertEq(tickets[round], round * events + id);
                assertEq(nft.eventOf(tickets[round]), id);
                assertEq(nft.ownerOf(tickets[round]), _wallet(round));
                if (id % 2 == 1) vm.expectRevert(ITicketPlatform.EventNotCancelled.selector);
                vm.prank(_wallet(round));
                platform.claimRefund(tickets[round]);
            }
        }

        for (uint256 round = 0; round < rounds; round++) {
            assertEq(platform.pendingWithdrawals(_wallet(round)), refunds);
            _withdraw(_wallet(round));
        }
        assertEq(address(platform).balance, proceeds); // refunds did not touch the other events

        vm.warp(platform.getEvent(1).endsAt);
        for (uint256 id = 1; id <= events; id += 2) {
            vm.prank(organizer);
            platform.claimProceeds(id);
        }
        _withdraw(organizer);
        assertEq(organizer.balance, proceeds);
        assertEq(address(platform).balance, 0);
    }

    function test_OneTicketResoldHundredTimes() public {
        uint256 wallets = 10;
        uint256 resales = 100;
        uint256 eventId = _create(_params());
        uint256 maxPrice = platform.maxResalePrice(PRICE, 12_500);
        uint256 tokenId = _buy(_wallet(0), eventId);

        for (uint256 i = 0; i < resales; i++) {
            address seller = _wallet(i % wallets);
            // The cap follows the original price, not the last one.
            vm.expectRevert(abi.encodeWithSelector(ITicketPlatform.InvalidResalePrice.selector, maxPrice));
            vm.prank(seller);
            platform.listTicket(tokenId, maxPrice + 1);

            _resell(tokenId, seller, _wallet((i + 1) % wallets), maxPrice);
        }
        assertEq(address(platform).balance, PRICE + resales * maxPrice);
        assertEq(nft.ownerOf(tokenId), _wallet(0));

        vm.prank(organizer);
        platform.cancelEvent(eventId);
        vm.prank(_wallet(0));
        platform.claimRefund(tokenId);

        // Every wallet bought and sold ten times at the same price, so all of them break even.
        for (uint256 i = 0; i < wallets; i++) {
            _withdraw(_wallet(i));
            assertEq(_wallet(i).balance, FUNDS);
        }
        assertEq(address(platform).balance, 0);
    }

    /// An unbounded loop would make these calls more expensive at every sale, until refunds no longer
    /// fit in a block. Isolation runs every call as its own transaction, so storage always starts cold.
    /// forge-config: default.isolate = true
    function test_GasDoesNotGrowWithTicketsOrEvents() public {
        Gas memory early = _measure(2);
        for (uint256 i = 0; i < 500; i++) {
            _create(_params());
        }
        Gas memory late = _measure(1000);

        _checkGas("buyTicket", early.buyTicket, late.buyTicket);
        _checkGas("buyResale", early.buyResale, late.buyResale);
        _checkGas("claimRefund", early.claimRefund, late.claimRefund);
        _checkGas("withdraw", early.withdraw, late.withdraw);
    }

    /// Gas of the four calls, made by new wallets, on an event that has already sold `sold` tickets.
    function _measure(uint256 sold) private returns (Gas memory gas) {
        uint256 eventId = _createBig(sold + 1);
        for (uint256 i = 0; i < sold; i++) {
            _buy(_wallet(i), eventId);
        }

        address seller = makeAddr(string.concat("seller", vm.toString(sold)));
        address holder = makeAddr(string.concat("holder", vm.toString(sold)));
        vm.deal(seller, FUNDS);
        vm.deal(holder, FUNDS);

        uint256 tokenId = _buy(seller, eventId);
        gas.buyTicket = vm.lastFrameGas().gasTotalUsed;
        _resell(tokenId, seller, holder, RESALE_PRICE);
        gas.buyResale = vm.lastFrameGas().gasTotalUsed;

        vm.prank(organizer);
        platform.cancelEvent(eventId);
        vm.prank(holder);
        platform.claimRefund(tokenId);
        gas.claimRefund = vm.lastFrameGas().gasTotalUsed;
        _withdraw(holder);
        gas.withdraw = vm.lastFrameGas().gasTotalUsed;
    }

    function _checkGas(string memory name, uint256 early, uint256 late) private pure {
        console.log(name, early, late);
        // Larger ids cost a few gas more as calldata; one storage read per ticket would cost over 100,000.
        assertApproxEqAbs(late, early, 500, name);
    }

    function _createBig(uint256 capacity) private returns (uint256) {
        ITicketPlatform.CreateEventParams memory p = _params();
        p.capacity = uint32(capacity);
        return _create(p);
    }

    function _resell(uint256 tokenId, address seller, address buyer, uint256 price) private {
        vm.prank(seller);
        platform.listTicket(tokenId, price);
        vm.prank(buyer);
        platform.buyResale{value: price}(tokenId);
    }

    function _withdraw(address account) private {
        vm.prank(account);
        platform.withdraw();
    }

    function _priceOf(uint256 eventId) private pure returns (uint256) {
        return eventId * 0.001 ether + eventId; // every event has its own price, down to the wei
    }

    /// The wallet with this number, funded on first use.
    function _wallet(uint256 index) private returns (address wallet) {
        wallet = address(uint160(0x10000 + index));
        if (wallet.balance == 0) vm.deal(wallet, FUNDS);
    }
}

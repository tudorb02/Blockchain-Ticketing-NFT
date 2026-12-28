// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ITicketPlatform} from "../../src/interfaces/ITicketPlatform.sol";
import {ITicketNFT} from "../../src/interfaces/ITicketNFT.sol";

/// The web app relies on these exact values, so a change here breaks it without any compiler error.
contract InterfacesTest is Test {
    function test_CheckInStatusOrderMatchesWebApp() public pure {
        assertEq(uint256(ITicketPlatform.CheckInStatus.Valid), 0);
        assertEq(uint256(ITicketPlatform.CheckInStatus.TicketNotFound), 1);
        assertEq(uint256(ITicketPlatform.CheckInStatus.EventCancelled), 2);
        assertEq(uint256(ITicketPlatform.CheckInStatus.NotOpenYet), 3);
        assertEq(uint256(ITicketPlatform.CheckInStatus.EventEnded), 4);
        assertEq(uint256(ITicketPlatform.CheckInStatus.AlreadyUsed), 5);
        assertEq(uint256(ITicketPlatform.CheckInStatus.InvalidDeadline), 6);
        assertEq(uint256(ITicketPlatform.CheckInStatus.WrongSigner), 7);
    }

    function test_CreateEventFieldOrderMatchesWebApp() public pure {
        assertEq(
            ITicketPlatform.createEvent.selector,
            bytes4(keccak256("createEvent((string,string,uint64,uint64,uint256,uint32,uint32,uint16))"))
        );
    }

    function test_FunctionSignaturesMatchPlan() public pure {
        assertEq(ITicketPlatform.buyTicket.selector, bytes4(keccak256("buyTicket(uint256)")));
        assertEq(ITicketPlatform.listTicket.selector, bytes4(keccak256("listTicket(uint256,uint256)")));
        assertEq(ITicketPlatform.checkIn.selector, bytes4(keccak256("checkIn(uint256,uint256,bytes)")));
        assertEq(ITicketNFT.mint.selector, bytes4(keccak256("mint(address,uint256)")));
    }
}

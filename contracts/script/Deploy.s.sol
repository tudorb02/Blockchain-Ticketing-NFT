// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TicketPlatform} from "../src/TicketPlatform.sol";
import {ITicketPlatform} from "../src/interfaces/ITicketPlatform.sol";

/// Publică platforma și aprobă ca organizator contul care o publică.
/// Pe Anvil creează și două evenimente, ca aplicația web să aibă ce afișa.
contract Deploy is Script {
    function run() external returns (TicketPlatform platform) {
        vm.startBroadcast();
        platform = new TicketPlatform();
        platform.setOrganizerApproval(msg.sender, true);
        if (block.chainid == 31337) {
            _createDemoEvent(platform, "Concert in aer liber", 30 days, 0.05 ether, 100);
            _createDemoEvent(platform, "Seara de teatru", 14 days, 0.02 ether, 3);
        }
        vm.stopBroadcast();

        console.log("TicketPlatform:", address(platform));
        console.log("TicketNFT:     ", platform.nft());
    }

    function _createDemoEvent(
        TicketPlatform platform,
        string memory name,
        uint256 startsIn,
        uint256 price,
        uint32 capacity
    ) private {
        platform.createEvent(
            ITicketPlatform.CreateEventParams({
                name: name,
                metadataURI: "",
                startsAt: uint64(block.timestamp + startsIn),
                endsAt: uint64(block.timestamp + startsIn + 3 hours),
                price: price,
                capacity: capacity,
                maxPerWallet: 2,
                maxResaleBps: 12_500
            })
        );
    }
}

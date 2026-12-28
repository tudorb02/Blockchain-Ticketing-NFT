// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";
import {MockV3Aggregator} from "@chainlink/contracts/src/v0.8/tests/MockV3Aggregator.sol";
import {TicketPlatform} from "../src/TicketPlatform.sol";
import {ITicketPlatform} from "../src/interfaces/ITicketPlatform.sol";

/// Publică platforma și aprobă ca organizator contul care o publică.
/// Pe Anvil creează și un preț ETH/USD de probă și trei evenimente, ca aplicația web să aibă ce afișa.
contract Deploy is Script {
    uint256 internal constant ANVIL = 31337;
    uint256 internal constant SEPOLIA = 11155111;
    // https://docs.chain.link/data-feeds/price-feeds/addresses?network=ethereum&page=1#sepolia-testnet
    address internal constant SEPOLIA_ETH_USD = 0x694AA1769357215DE4FAC081bf1f309aDC325306;

    error UnsupportedChain(uint256 chainId);

    function run() external returns (TicketPlatform platform) {
        if (block.chainid != ANVIL && block.chainid != SEPOLIA) revert UnsupportedChain(block.chainid);

        vm.startBroadcast();
        if (block.chainid == SEPOLIA) {
            platform = new TicketPlatform(AggregatorV3Interface(SEPOLIA_ETH_USD), 3 hours);
        } else {
            platform = new TicketPlatform(new MockV3Aggregator(8, 3_000e8), 365 days);
        }
        platform.setOrganizerApproval(msg.sender, true);
        if (block.chainid == ANVIL) _createDemoEvents(platform);
        vm.stopBroadcast();

        console.log("TicketPlatform:", address(platform));
        console.log("TicketNFT:     ", platform.nft());
    }

    function _createDemoEvents(TicketPlatform platform) private {
        _createEvent(
            platform,
            unicode"Concert în aer liber",
            "ipfs://bafkreieqsr7dr6gepndhd7wmw5m3orddrhcgwl6xefqy57tshrmqi7phy4",
            30 days,
            0.05 ether,
            100
        );
        _createEvent(
            platform,
            unicode"Seară de teatru",
            "ipfs://bafkreifms76dm2tb35al7irzkgokjwkvbr3zwvrdrxec5lvughive7pyji",
            14 days,
            0.02 ether,
            3
        );
        // Începe peste o oră, deci intrarea este deja deschisă și se poate arăta fără așteptare.
        _createEvent(
            platform,
            unicode"Seară de jazz",
            "ipfs://bafkreifgw63ifqcczqgdmyhnq2qaaixgesbektum6humuxvvdhyr7x7ivi",
            1 hours,
            0.03 ether,
            40
        );
    }

    function _createEvent(
        TicketPlatform platform,
        string memory name,
        string memory metadataURI,
        uint256 startsIn,
        uint256 price,
        uint32 capacity
    ) private {
        platform.createEvent(
            ITicketPlatform.CreateEventParams({
                name: name,
                metadataURI: metadataURI,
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

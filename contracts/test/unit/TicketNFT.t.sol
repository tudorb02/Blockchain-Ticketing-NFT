// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {TicketNFT} from "../../src/TicketNFT.sol";
import {ITicketNFT} from "../../src/interfaces/ITicketNFT.sol";

/// The test contract plays the role of the platform.
contract TicketNFTTest is Test {
    TicketNFT internal nft;
    address internal ana = makeAddr("ana");
    address internal bogdan = makeAddr("bogdan");

    function setUp() public {
        nft = new TicketNFT(address(this));
    }

    function test_MintRecordsHolderAndEvent() public {
        uint256 tokenId = nft.mint(ana, 7);

        assertEq(tokenId, 1); // 0 is never a valid ticket
        assertEq(nft.ownerOf(tokenId), ana);
        assertEq(nft.eventOf(tokenId), 7);
        assertEq(nft.tokenOfOwnerByIndex(ana, 0), tokenId);
    }

    function test_EventOfUnknownTicketIsZero() public view {
        assertEq(nft.eventOf(1), 0);
    }

    function test_TicketsOfSameEventShareURI() public {
        nft.setEventURI(1, "ipfs://one");
        nft.setEventURI(2, "ipfs://two");
        uint256 first = nft.mint(ana, 1);
        uint256 second = nft.mint(bogdan, 1);
        uint256 other = nft.mint(ana, 2);

        assertEq(nft.tokenURI(first), "ipfs://one");
        assertEq(nft.tokenURI(second), "ipfs://one");
        assertEq(nft.tokenURI(other), "ipfs://two");
    }

    function test_RevertWhen_URIOfUnknownTicket() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        nft.tokenURI(1);
    }

    function test_PlatformCanTransfer() public {
        uint256 tokenId = nft.mint(ana, 1);
        nft.platformTransfer(ana, bogdan, tokenId);
        assertEq(nft.ownerOf(tokenId), bogdan);
    }

    function test_RevertWhen_NotPlatform() public {
        uint256 tokenId = nft.mint(ana, 1);

        vm.startPrank(ana);
        vm.expectRevert(ITicketNFT.OnlyPlatform.selector);
        nft.mint(ana, 1);
        vm.expectRevert(ITicketNFT.OnlyPlatform.selector);
        nft.setEventURI(1, "x");
        vm.expectRevert(ITicketNFT.OnlyPlatform.selector);
        nft.platformTransfer(ana, bogdan, tokenId);
        vm.stopPrank();
    }

    function test_RevertWhen_HolderTransfersDirectly() public {
        uint256 tokenId = nft.mint(ana, 1);

        vm.startPrank(ana);
        vm.expectRevert(ITicketNFT.TransferOnlyViaPlatform.selector);
        nft.transferFrom(ana, bogdan, tokenId);
        vm.expectRevert(ITicketNFT.TransferOnlyViaPlatform.selector);
        nft.safeTransferFrom(ana, bogdan, tokenId);
        vm.stopPrank();
    }

    function test_RevertWhen_AccountApprovedForOneTicketTransfers() public {
        uint256 tokenId = nft.mint(ana, 1);
        vm.prank(ana);
        nft.approve(bogdan, tokenId);

        vm.prank(bogdan);
        vm.expectRevert(ITicketNFT.TransferOnlyViaPlatform.selector);
        nft.transferFrom(ana, bogdan, tokenId);
    }

    function test_RevertWhen_ApprovedAccountTransfers() public {
        uint256 tokenId = nft.mint(ana, 1);
        vm.prank(ana);
        nft.setApprovalForAll(bogdan, true);

        vm.prank(bogdan);
        vm.expectRevert(ITicketNFT.TransferOnlyViaPlatform.selector);
        nft.transferFrom(ana, bogdan, tokenId);
    }
}

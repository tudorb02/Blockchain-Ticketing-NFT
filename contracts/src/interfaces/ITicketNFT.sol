// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITicketNFT {
    error OnlyPlatform();
    error TransferOnlyViaPlatform();

    function setEventURI(uint256 eventId, string calldata uri) external; // onlyPlatform
    function mint(address to, uint256 eventId) external returns (uint256 tokenId); // onlyPlatform
    function platformTransfer(address from, address to, uint256 tokenId) external; // onlyPlatform
    function eventOf(uint256 tokenId) external view returns (uint256); // 0 = bilet inexistent
}

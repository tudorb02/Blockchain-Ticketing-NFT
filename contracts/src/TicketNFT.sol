// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {ITicketNFT} from "./interfaces/ITicketNFT.sol";

/// @title TicketNFT
/// @notice Biletele, ca NFT-uri ERC-721. Doar platforma le poate crea și muta,
///         ca plafonul la revânzare să nu poată fi ocolit.
contract TicketNFT is ERC721Enumerable, ITicketNFT {
    address public immutable platform;

    /// @inheritdoc ITicketNFT
    mapping(uint256 tokenId => uint256 eventId) public eventOf;

    mapping(uint256 eventId => string uri) private _eventURIs;

    modifier onlyPlatform() {
        if (msg.sender != platform) revert OnlyPlatform();
        _;
    }

    constructor(address platform_) ERC721("Event Ticket", "TICKET") {
        platform = platform_;
    }

    function setEventURI(uint256 eventId, string calldata uri) external onlyPlatform {
        _eventURIs[eventId] = uri;
    }

    /// @dev Folosește `_mint`, nu `_safeMint`: nu apelează cumpărătorul, deci nu deschide calea unui reentrancy.
    function mint(address to, uint256 eventId) external onlyPlatform returns (uint256 tokenId) {
        tokenId = totalSupply() + 1; // biletele nu se ard, deci numărul nu se repetă
        eventOf[tokenId] = eventId;
        _mint(to, tokenId);
    }

    function platformTransfer(address from, address to, uint256 tokenId) external onlyPlatform {
        _transfer(from, to, tokenId);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return _eventURIs[eventOf[tokenId]];
    }

    /// @dev Orice creare sau mutare trece pe aici, inclusiv `transferFrom` și `safeTransferFrom`.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        if (msg.sender != platform) revert TransferOnlyViaPlatform();
        return super._update(to, tokenId, auth);
    }
}

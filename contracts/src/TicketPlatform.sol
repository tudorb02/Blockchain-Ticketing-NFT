// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ITicketNFT} from "./interfaces/ITicketNFT.sol";
import {ITicketPlatform} from "./interfaces/ITicketPlatform.sol";
import {TicketNFT} from "./TicketNFT.sol";

/// @title TicketPlatform
/// @notice Creează evenimente și vinde bilete. Banii rămân în contract, ca rambursarea să fie mereu posibilă.
/// @dev Va moșteni `ITicketPlatform` când toate funcțiile din interfață sunt scrise (etapele 2-5).
///      Până atunci, testele îl apelează prin interfață, ca semnăturile să rămână identice.
contract TicketPlatform is Ownable {
    uint16 private constant MIN_RESALE_BPS = 10_000; // 100%
    uint16 private constant MAX_RESALE_BPS = 12_500; // 125%

    ITicketNFT private immutable _nft;

    /// @notice Numărul de evenimente. Primul eveniment are id-ul 1.
    uint256 public eventCount;

    mapping(address account => bool) public isApprovedOrganizer;
    /// @notice Câte bilete a cumpărat un cont la vânzarea inițială.
    mapping(uint256 eventId => mapping(address buyer => uint256)) public purchasedBy;

    mapping(uint256 eventId => ITicketPlatform.EventData) private _events;

    modifier onlyApprovedOrganizer() {
        if (!isApprovedOrganizer[msg.sender]) revert ITicketPlatform.OrganizerNotApproved();
        _;
    }

    modifier eventExists(uint256 eventId) {
        if (_events[eventId].organizer == address(0)) revert ITicketPlatform.EventNotFound();
        _;
    }

    constructor() Ownable(msg.sender) {
        _nft = new TicketNFT(address(this));
    }

    function setOrganizerApproval(address account, bool approved) external onlyOwner {
        isApprovedOrganizer[account] = approved;
        emit ITicketPlatform.OrganizerApprovalChanged(account, approved);
    }

    function createEvent(ITicketPlatform.CreateEventParams calldata params)
        external
        onlyApprovedOrganizer
        returns (uint256 eventId)
    {
        if (
            bytes(params.name).length == 0 || params.startsAt <= block.timestamp || params.endsAt <= params.startsAt
                || params.price == 0 || params.capacity == 0 || params.maxPerWallet == 0
                || params.maxResaleBps < MIN_RESALE_BPS || params.maxResaleBps > MAX_RESALE_BPS
        ) revert ITicketPlatform.InvalidEventParams();

        eventId = ++eventCount;
        ITicketPlatform.EventData storage e = _events[eventId];
        e.name = params.name;
        e.metadataURI = params.metadataURI;
        e.organizer = msg.sender;
        e.startsAt = params.startsAt;
        e.endsAt = params.endsAt;
        e.price = params.price;
        e.capacity = params.capacity;
        e.maxPerWallet = params.maxPerWallet;
        e.maxResaleBps = params.maxResaleBps;

        emit ITicketPlatform.EventCreated(eventId, msg.sender, params.name);
        _nft.setEventURI(eventId, params.metadataURI);
    }

    /// @notice Cumpără un bilet la prețul inițial. Suma trimisă trebuie să fie exact prețul.
    function buyTicket(uint256 eventId) external payable eventExists(eventId) returns (uint256 tokenId) {
        ITicketPlatform.EventData storage e = _events[eventId];
        uint256 price = e.price;

        if (block.timestamp >= e.startsAt) revert ITicketPlatform.SalesClosed();
        if (e.sold >= e.capacity) revert ITicketPlatform.SoldOut();
        if (purchasedBy[eventId][msg.sender] >= e.maxPerWallet) revert ITicketPlatform.WalletLimitReached();
        if (msg.value != price) revert ITicketPlatform.WrongPayment(price, msg.value);

        e.sold++;
        purchasedBy[eventId][msg.sender]++;

        tokenId = _nft.mint(msg.sender, eventId);
        emit ITicketPlatform.TicketSold(eventId, tokenId, msg.sender, price);
    }

    function nft() external view returns (address) {
        return address(_nft);
    }

    function getEvent(uint256 eventId) external view eventExists(eventId) returns (ITicketPlatform.EventData memory) {
        return _events[eventId];
    }
}

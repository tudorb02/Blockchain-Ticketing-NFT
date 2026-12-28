// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ITicketPlatform} from "./interfaces/ITicketPlatform.sol";
import {PriceLib} from "./libraries/PriceLib.sol";
import {TicketNFT} from "./TicketNFT.sol";

/// @title TicketPlatform
/// @notice Creează evenimente și vinde bilete. Banii rămân în contract, ca rambursarea să fie mereu posibilă.
/// @dev Va moșteni `ITicketPlatform` când toate funcțiile din interfață sunt scrise (etapele 2-5).
///      Până atunci, testele îl apelează prin interfață, ca semnăturile să rămână identice.
contract TicketPlatform is Ownable, EIP712, ReentrancyGuard {
    struct TicketState {
        uint256 listingPrice; // 0 = nu este la vânzare
        bool used;
        bool refunded;
    }

    uint16 private constant MIN_RESALE_BPS = 10_000; // 100%
    uint16 private constant MAX_RESALE_BPS = 12_500; // 125%

    uint256 private constant ENTRY_OPENS_BEFORE = 2 hours;
    /// Aplicația cere semnături valabile 2 minute; minutul în plus acoperă diferențele de ceas.
    uint256 private constant MAX_SIGNATURE_AGE = 3 minutes;
    bytes32 private constant CHECK_IN_TYPEHASH = keccak256("CheckIn(uint256 tokenId,uint256 deadline)");

    TicketNFT private immutable _nft;

    /// @notice Numărul de evenimente. Primul eveniment are id-ul 1.
    uint256 public eventCount;

    mapping(address account => bool) public isApprovedOrganizer;
    /// @notice Câte bilete a cumpărat un cont la vânzarea inițială.
    mapping(uint256 eventId => mapping(address buyer => uint256)) public purchasedBy;

    /// @notice Banii pe care un cont și-i poate retrage cu `withdraw`.
    mapping(address account => uint256) public pendingWithdrawals;

    mapping(uint256 eventId => ITicketPlatform.EventData) private _events;
    mapping(uint256 eventId => uint256[]) private _eventTickets;
    mapping(uint256 tokenId => TicketState) private _tickets;

    modifier onlyApprovedOrganizer() {
        if (!isApprovedOrganizer[msg.sender]) revert ITicketPlatform.OrganizerNotApproved();
        _;
    }

    modifier eventExists(uint256 eventId) {
        if (_events[eventId].organizer == address(0)) revert ITicketPlatform.EventNotFound();
        _;
    }

    modifier eventActive(uint256 eventId) {
        if (_events[eventId].cancelled) revert ITicketPlatform.EventIsCancelled();
        _;
    }

    modifier onlyOrganizer(uint256 eventId) {
        if (_events[eventId].organizer != msg.sender) revert ITicketPlatform.NotOrganizer();
        _;
    }

    modifier ticketExists(uint256 tokenId) {
        if (_nft.eventOf(tokenId) == 0) revert ITicketPlatform.TicketNotFound();
        _;
    }

    modifier onlyTicketHolder(uint256 tokenId) {
        if (_nft.ownerOf(tokenId) != msg.sender) revert ITicketPlatform.NotTicketHolder();
        _;
    }

    constructor() Ownable(msg.sender) EIP712("TicketPlatform", "1") {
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
    function buyTicket(uint256 eventId)
        external
        payable
        eventExists(eventId)
        eventActive(eventId)
        returns (uint256 tokenId)
    {
        ITicketPlatform.EventData storage e = _events[eventId];
        uint256 price = e.price;

        if (block.timestamp >= e.startsAt) revert ITicketPlatform.SalesClosed();
        if (e.sold >= e.capacity) revert ITicketPlatform.SoldOut();
        if (purchasedBy[eventId][msg.sender] >= e.maxPerWallet) revert ITicketPlatform.WalletLimitReached();
        if (msg.value != price) revert ITicketPlatform.WrongPayment(price, msg.value);

        e.sold++;
        purchasedBy[eventId][msg.sender]++;

        tokenId = _nft.mint(msg.sender, eventId);
        _eventTickets[eventId].push(tokenId);
        emit ITicketPlatform.TicketSold(eventId, tokenId, msg.sender, price);
    }

    /// @notice Pune biletul la vânzare sau îi schimbă prețul. Biletul rămâne la vânzător până la plată.
    function listTicket(uint256 tokenId, uint256 price)
        external
        ticketExists(tokenId)
        onlyTicketHolder(tokenId)
        eventActive(_nft.eventOf(tokenId))
    {
        uint256 eventId = _nft.eventOf(tokenId);
        ITicketPlatform.EventData storage e = _events[eventId];
        if (block.timestamp >= e.endsAt) revert ITicketPlatform.EventHasEnded();

        if (_tickets[tokenId].used) revert ITicketPlatform.TicketAlreadyUsed();

        uint256 maxPrice = PriceLib.maxResalePrice(e.price, e.maxResaleBps);
        if (price == 0 || price > maxPrice) revert ITicketPlatform.InvalidResalePrice(maxPrice);

        _tickets[tokenId].listingPrice = price;
        emit ITicketPlatform.TicketListed(eventId, tokenId, msg.sender, price);
    }

    function cancelListing(uint256 tokenId) external ticketExists(tokenId) onlyTicketHolder(tokenId) {
        if (_tickets[tokenId].listingPrice == 0) revert ITicketPlatform.NotListed();
        delete _tickets[tokenId].listingPrice;
        emit ITicketPlatform.ListingCancelled(_nft.eventOf(tokenId), tokenId);
    }

    /// @notice Cumpără un bilet revândut. Suma i se trece vânzătorului în cont, pentru retragere.
    function buyResale(uint256 tokenId) external payable ticketExists(tokenId) eventActive(_nft.eventOf(tokenId)) {
        uint256 eventId = _nft.eventOf(tokenId);
        if (block.timestamp >= _events[eventId].endsAt) revert ITicketPlatform.EventHasEnded();

        uint256 price = _tickets[tokenId].listingPrice;
        address seller = _nft.ownerOf(tokenId);
        if (price == 0) revert ITicketPlatform.NotListed();
        if (seller == msg.sender) revert ITicketPlatform.CannotBuyOwnTicket();
        if (msg.value != price) revert ITicketPlatform.WrongPayment(price, msg.value);

        delete _tickets[tokenId].listingPrice;
        _credit(seller, price);

        _nft.platformTransfer(seller, msg.sender, tokenId);
        emit ITicketPlatform.TicketResold(eventId, tokenId, seller, msg.sender, price);
    }

    /// @notice Marchează biletul ca folosit, dacă semnătura este a deținătorului actual.
    function checkIn(uint256 tokenId, uint256 deadline, bytes calldata signature)
        external
        ticketExists(tokenId)
        onlyOrganizer(_nft.eventOf(tokenId))
    {
        ITicketPlatform.CheckInStatus status = verifyCheckIn(tokenId, deadline, signature);
        if (status != ITicketPlatform.CheckInStatus.Valid) revert ITicketPlatform.CheckInRejected(status);

        _tickets[tokenId].used = true;
        delete _tickets[tokenId].listingPrice;
        emit ITicketPlatform.CheckedIn(_nft.eventOf(tokenId), tokenId, _nft.ownerOf(tokenId));
    }

    /// @notice Anulează evenimentul. Din acest moment, fiecare deținător își poate cere banii.
    function cancelEvent(uint256 eventId) external eventExists(eventId) onlyOrganizer(eventId) eventActive(eventId) {
        ITicketPlatform.EventData storage e = _events[eventId];
        if (block.timestamp >= e.endsAt) revert ITicketPlatform.EventHasEnded();
        e.cancelled = true;
        emit ITicketPlatform.EventCancelled(eventId);
    }

    /// @notice Trece prețul inițial în contul deținătorului actual. Diferența plătită la revânzare
    ///         a ajuns deja la vânzător și nu se returnează.
    function claimRefund(uint256 tokenId) external ticketExists(tokenId) onlyTicketHolder(tokenId) {
        uint256 eventId = _nft.eventOf(tokenId);
        ITicketPlatform.EventData storage e = _events[eventId];
        if (!e.cancelled) revert ITicketPlatform.EventNotCancelled();
        if (_tickets[tokenId].refunded) revert ITicketPlatform.AlreadyRefunded();

        _tickets[tokenId].refunded = true;
        _credit(msg.sender, e.price);
        emit ITicketPlatform.RefundClaimed(eventId, tokenId, msg.sender, e.price);
    }

    /// @notice Trece încasările din vânzarea inițială în contul organizatorului, după final.
    function claimProceeds(uint256 eventId) external eventExists(eventId) onlyOrganizer(eventId) eventActive(eventId) {
        ITicketPlatform.EventData storage e = _events[eventId];
        if (block.timestamp < e.endsAt) revert ITicketPlatform.EventNotEnded();
        if (e.proceedsClaimed) revert ITicketPlatform.AlreadyClaimed();

        e.proceedsClaimed = true;
        uint256 amount = e.price * e.sold;
        _credit(msg.sender, amount);
        emit ITicketPlatform.ProceedsClaimed(eventId, msg.sender, amount);
    }

    /// @notice Withdrawal Pattern: fiecare își retrage singur banii, deci un cont care refuză ETH
    ///         nu îi poate bloca pe ceilalți.
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert ITicketPlatform.NothingToWithdraw();

        pendingWithdrawals[msg.sender] = 0; // înainte de trimitere, ca un reentrancy să găsească soldul 0
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert ITicketPlatform.TransferFailed();
        emit ITicketPlatform.Withdrawn(msg.sender, amount);
    }

    function nft() external view returns (address) {
        return address(_nft);
    }

    function getEvent(uint256 eventId) external view eventExists(eventId) returns (ITicketPlatform.EventData memory) {
        return _events[eventId];
    }

    function getTicket(uint256 tokenId)
        external
        view
        ticketExists(tokenId)
        returns (ITicketPlatform.TicketInfo memory)
    {
        TicketState storage t = _tickets[tokenId];
        return ITicketPlatform.TicketInfo({
            eventId: _nft.eventOf(tokenId),
            holder: _nft.ownerOf(tokenId),
            listingPrice: t.listingPrice,
            used: t.used,
            refunded: t.refunded
        });
    }

    /// @notice Verifică gratuit un cod de intrare, fără să marcheze biletul.
    function verifyCheckIn(uint256 tokenId, uint256 deadline, bytes calldata signature)
        public
        view
        returns (ITicketPlatform.CheckInStatus)
    {
        uint256 eventId = _nft.eventOf(tokenId);
        if (eventId == 0) return ITicketPlatform.CheckInStatus.TicketNotFound;

        ITicketPlatform.EventData storage e = _events[eventId];
        if (e.cancelled) return ITicketPlatform.CheckInStatus.EventCancelled;
        if (block.timestamp + ENTRY_OPENS_BEFORE < e.startsAt) return ITicketPlatform.CheckInStatus.NotOpenYet;
        if (block.timestamp >= e.endsAt) return ITicketPlatform.CheckInStatus.EventEnded;
        if (_tickets[tokenId].used) return ITicketPlatform.CheckInStatus.AlreadyUsed;
        if (deadline < block.timestamp || deadline > block.timestamp + MAX_SIGNATURE_AGE) {
            return ITicketPlatform.CheckInStatus.InvalidDeadline;
        }

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(CHECK_IN_TYPEHASH, tokenId, deadline)));
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, signature);
        if (err != ECDSA.RecoverError.NoError || signer != _nft.ownerOf(tokenId)) {
            return ITicketPlatform.CheckInStatus.WrongSigner;
        }
        return ITicketPlatform.CheckInStatus.Valid;
    }

    function ticketsOfEvent(uint256 eventId) external view eventExists(eventId) returns (uint256[] memory) {
        return _eventTickets[eventId];
    }

    function maxResalePrice(uint256 originalPrice, uint16 maxResaleBps) external pure returns (uint256) {
        return PriceLib.maxResalePrice(originalPrice, maxResaleBps);
    }

    function _credit(address account, uint256 amount) private {
        pendingWithdrawals[account] += amount;
    }
}

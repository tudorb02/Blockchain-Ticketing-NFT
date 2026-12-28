// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITicketPlatform {
    struct CreateEventParams {
        string name;
        string metadataURI; // ipfs://<CID>, același pentru toate biletele evenimentului
        uint64 startsAt; // secunde Unix
        uint64 endsAt;
        uint256 price; // wei
        uint32 capacity;
        uint32 maxPerWallet; // doar la vânzarea inițială
        uint16 maxResaleBps; // 10000 = 100%, 12500 = 125%
    }

    struct EventData {
        string name;
        string metadataURI;
        address organizer;
        uint64 startsAt;
        uint64 endsAt;
        uint256 price;
        uint32 capacity;
        uint32 sold;
        uint32 maxPerWallet;
        uint16 maxResaleBps;
        bool cancelled;
        bool proceedsClaimed;
    }

    struct TicketInfo {
        uint256 eventId;
        address holder;
        uint256 listingPrice; // 0 = nu este la vânzare
        bool used;
        bool refunded;
    }

    enum CheckInStatus {
        Valid, // 0
        TicketNotFound, // 1
        EventCancelled, // 2
        NotOpenYet, // 3
        EventEnded, // 4
        AlreadyUsed, // 5
        InvalidDeadline, // 6
        WrongSigner // 7
    }

    event OrganizerApprovalChanged(address indexed account, bool approved);
    event EventCreated(uint256 indexed eventId, address indexed organizer, string name);
    event TicketSold(uint256 indexed eventId, uint256 indexed tokenId, address indexed buyer, uint256 price);
    event TicketListed(uint256 indexed eventId, uint256 indexed tokenId, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed eventId, uint256 indexed tokenId);
    event TicketResold(
        uint256 indexed eventId, uint256 indexed tokenId, address seller, address indexed buyer, uint256 price
    );
    event CheckedIn(uint256 indexed eventId, uint256 indexed tokenId, address indexed holder);
    event EventCancelled(uint256 indexed eventId);
    event RefundClaimed(uint256 indexed eventId, uint256 indexed tokenId, address indexed holder, uint256 amount);
    event ProceedsClaimed(uint256 indexed eventId, address indexed organizer, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);

    error OrganizerNotApproved();
    error InvalidEventParams();
    error EventNotFound();
    error TicketNotFound();
    error NotOrganizer();
    error NotTicketHolder();
    error EventIsCancelled();
    error EventNotCancelled();
    error SalesClosed();
    error EventHasEnded();
    error EventNotEnded();
    error SoldOut();
    error WalletLimitReached();
    error WrongPayment(uint256 expected, uint256 sent);
    error InvalidResalePrice(uint256 maxAllowed);
    error NotListed();
    error CannotBuyOwnTicket();
    error TicketAlreadyUsed();
    error AlreadyRefunded();
    error AlreadyClaimed();
    error NothingToWithdraw();
    error TransferFailed();
    error CheckInRejected(CheckInStatus status);
    error StalePrice();

    function setOrganizerApproval(address account, bool approved) external; // doar administratorul
    function createEvent(CreateEventParams calldata params) external returns (uint256 eventId);
    function buyTicket(uint256 eventId) external payable returns (uint256 tokenId);
    function listTicket(uint256 tokenId, uint256 price) external;
    function cancelListing(uint256 tokenId) external;
    function buyResale(uint256 tokenId) external payable;
    function checkIn(uint256 tokenId, uint256 deadline, bytes calldata signature) external;
    function cancelEvent(uint256 eventId) external;
    function claimRefund(uint256 tokenId) external;
    function claimProceeds(uint256 eventId) external;
    function withdraw() external;

    function isApprovedOrganizer(address account) external view returns (bool);
    function nft() external view returns (address);
    function eventCount() external view returns (uint256);
    function getEvent(uint256 eventId) external view returns (EventData memory);
    function getTicket(uint256 tokenId) external view returns (TicketInfo memory);
    function ticketsOfEvent(uint256 eventId) external view returns (uint256[] memory);
    function purchasedBy(uint256 eventId, address buyer) external view returns (uint256);
    function pendingWithdrawals(address account) external view returns (uint256);
    function verifyCheckIn(uint256 tokenId, uint256 deadline, bytes calldata signature)
        external
        view
        returns (CheckInStatus);
    function weiToUsdCents(uint256 weiAmount) external view returns (uint256);
    function maxResalePrice(uint256 originalPrice, uint16 maxResaleBps) external pure returns (uint256);
}

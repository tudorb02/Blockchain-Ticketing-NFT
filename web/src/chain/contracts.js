import { Contract } from 'ethers';
import platformAbi from '../contracts/TicketPlatform.json';
import nftAbi from '../contracts/TicketNFT.json';
import { PLATFORM_ADDRESS } from './config';
import { readProvider } from './provider';

export const platform = new Contract(PLATFORM_ADDRESS, platformAbi, readProvider);

export const isPlatformDeployed = async () => (await readProvider.getCode(PLATFORM_ADDRESS)) !== '0x';

let nftPromise;
function getNft() {
  nftPromise ??= platform.nft().then(
    (address) => new Contract(address, nftAbi, readProvider),
    (error) => {
      nftPromise = undefined; // o eroare de rețea nu trebuie ținută minte
      throw error;
    },
  );
  return nftPromise;
}

// ethers întoarce toate numerele ca BigInt. Sumele în wei rămân BigInt; restul încap sigur în Number.
function toEvent(id, data) {
  return {
    id,
    name: data.name,
    metadataURI: data.metadataURI,
    organizer: data.organizer,
    startsAt: Number(data.startsAt),
    endsAt: Number(data.endsAt),
    price: data.price,
    capacity: Number(data.capacity),
    sold: Number(data.sold),
    maxPerWallet: Number(data.maxPerWallet),
    maxResaleBps: Number(data.maxResaleBps),
    cancelled: data.cancelled,
    proceedsClaimed: data.proceedsClaimed,
  };
}

const toTicket = (id, data) => ({
  id,
  eventId: Number(data.eventId),
  holder: data.holder,
  listingPrice: data.listingPrice,
  used: data.used,
  refunded: data.refunded,
});

// platform.getEvent(id) ar apela metoda cu același nume din ethers (caută un eveniment în ABI),
// deci cerem explicit funcția contractului.
const readEvent = platform.getFunction('getEvent');
export const getEvent = async (id) => toEvent(id, await readEvent(id));
export const getTicket = async (id) => toTicket(id, await platform.getTicket(id));

/**
 * Toate evenimentele. Dacă știm ce evenimente s-au schimbat, le recitim doar pe acelea
 * (plus cele noi), nu toată lista.
 */
export async function getEvents(previous, changedIds) {
  const count = Number(await platform.eventCount());
  return Promise.all(
    Array.from({ length: count }, (_, index) => {
      const id = index + 1;
      const known = previous?.[index];
      return known && !changedIds.has(id) ? known : getEvent(id);
    }),
  );
}

/** Biletele de la revânzare ale unui eveniment, de la cel mai ieftin. */
export async function getResaleTickets(eventId) {
  const ids = await platform.ticketsOfEvent(eventId);
  const tickets = await Promise.all(ids.map(getTicket));
  return tickets
    .filter((ticket) => ticket.listingPrice > 0n)
    .sort((a, b) => (a.listingPrice < b.listingPrice ? -1 : 1));
}

/** Biletele unui cont, cu evenimentul fiecăruia. Cele mai noi sunt primele. */
export async function getTicketsOf(account) {
  const nft = await getNft();
  const count = Number(await nft.balanceOf(account));
  const ids = await Promise.all(
    Array.from({ length: count }, (_, index) => nft.tokenOfOwnerByIndex(account, index)),
  );
  const tickets = await Promise.all(ids.map(getTicket));
  const eventIds = [...new Set(tickets.map((ticket) => ticket.eventId))];
  const events = new Map((await Promise.all(eventIds.map(getEvent))).map((event) => [event.id, event]));
  return tickets
    .map((ticket) => ({ ...ticket, event: events.get(ticket.eventId) }))
    .sort((a, b) => (a.id < b.id ? 1 : -1));
}

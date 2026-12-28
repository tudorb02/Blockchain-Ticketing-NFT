import { CHAIN_ID, PLATFORM_ADDRESS } from './config';
import { platform } from './contracts';
import { getSigner, readProvider } from './provider';

const CODE_LIFETIME = 120; // secunde
const LOCAL_CHAIN_ID = 31337;

const DOMAIN = {
  name: 'TicketPlatform',
  version: '1',
  chainId: CHAIN_ID,
  verifyingContract: PLATFORM_ADDRESS,
};
const TYPES = {
  CheckIn: [
    { name: 'tokenId', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
  ],
};

/** Ora la care va rula contractul, în secunde Unix. */
export async function getChainTime() {
  // Pe Anvil ora poate fi mutată înainte pentru teste, iar ultimul bloc poate fi vechi.
  // Blocul "pending" are exact ora pe care ar primi-o următoarea tranzacție.
  if (CHAIN_ID === LOCAL_CHAIN_ID) return (await readProvider.getBlock('pending')).timestamp;
  const { timestamp } = await readProvider.getBlock('latest');
  return Math.max(timestamp, Math.floor(Date.now() / 1000));
}

/** Semnează codul de intrare (EIP-712). Semnarea e gratuită: nu trimite nicio tranzacție. */
export async function signEntryCode(account, tokenId) {
  const deadline = (await getChainTime()) + CODE_LIFETIME;
  const expiresAt = Date.now() + CODE_LIFETIME * 1000; // același moment, pe ceasul acestui calculator
  const signer = await getSigner(account);
  const signature = await signer.signTypedData(DOMAIN, TYPES, { tokenId, deadline });
  return { code: encodeEntryCode({ tokenId, deadline, signature }), expiresAt };
}

export const encodeEntryCode = ({ tokenId, deadline, signature }) => `bilet:${tokenId}:${deadline}:${signature}`;

/** Întoarce null dacă textul nu este un cod de intrare. */
export function decodeEntryCode(text) {
  const match = /^bilet:(\d{1,30}):(\d{1,12}):(0x[0-9a-f]{130})$/i.exec(text.trim());
  return match && { tokenId: BigInt(match[1]), deadline: BigInt(match[2]), signature: match[3] };
}

/** Rezultatul verificării din contract, ca număr din enum-ul CheckInStatus. */
export async function verifyEntryCode({ tokenId, deadline, signature }) {
  const blockTag = CHAIN_ID === LOCAL_CHAIN_ID ? 'pending' : 'latest';
  return Number(await platform.verifyCheckIn(tokenId, deadline, signature, { blockTag }));
}

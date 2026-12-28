// Observer: un singur "subiect" urmărește contractul, iar componentele se abonează la el.
//
// Nu folosim contract.on() pentru fiecare componentă: ar însemna câte un filtru interogat separat
// pentru fiecare eveniment, prea multe cereri pentru un nod public. Aici, oricâți abonați ar fi,
// la un bloc nou se face o singură cerere eth_getLogs pentru toate evenimentele platformei.
import { NETWORK, PLATFORM_ADDRESS } from './config';
import { platform } from './contracts';
import { readProvider } from './provider';

// Nodurile publice nu sunt mereu sincronizate între ele, așa că recitim și ultimele 2 blocuri.
// Un eveniment primit de două ori nu strică nimic: abonații doar recitesc starea din contract.
const OVERLAP = 2;
const MAX_RANGE = 500;
const MAX_RETRY_MS = 30_000;

const observers = new Set();
let lastBlock = null;
let failures = 0;
let timer;
let polling = false;

/** Blocul de la care începem. Se apelează la pornire, înainte ca paginile să citească date. */
export function startFrom(blockNumber) {
  lastBlock = blockNumber;
}

/**
 * Abonează o funcție, apelată cu { logs, missed, online }:
 *  - logs: evenimentele noi, decodate ({ name, args })
 *  - missed: true dacă am pierdut contactul cu lanțul și trebuie recitit totul
 *  - online: false când nodul nu răspunde
 * Întoarce funcția de dezabonare.
 */
export function subscribe(observer) {
  observers.add(observer);
  if (observers.size === 1) schedule(0);
  return () => {
    observers.delete(observer);
    if (observers.size === 0) clearTimeout(timer);
  };
}

/** Verifică imediat, fără să aștepte următoarea rundă (după o tranzacție proprie). */
export const checkNow = () => schedule(0);

const notify = (message) => observers.forEach((observer) => observer(message));

function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(poll, delay);
}

async function poll() {
  if (polling) return;
  polling = true;
  try {
    const block = await readProvider.getBlockNumber();
    // Bloc mai mic decât cel știut: lanțul local a fost repornit. Tolerăm un nod rămas puțin în urmă.
    const restarted = block < lastBlock - OVERLAP;
    if (block > lastBlock || restarted || failures > 0) {
      const missed = restarted || failures > 0 || block - lastBlock > MAX_RANGE;
      const logs = missed ? [] : await readLogs(Math.max(0, lastBlock + 1 - OVERLAP), block);
      lastBlock = block;
      failures = 0;
      notify({ logs, missed, online: true });
    }
  } catch {
    failures += 1; // lastBlock rămâne neschimbat, deci nu pierdem nimic
    notify({ logs: [], missed: false, online: false });
  }
  polling = false;
  if (observers.size > 0) schedule(Math.min(NETWORK.pollMs * 2 ** failures, MAX_RETRY_MS));
}

async function readLogs(fromBlock, toBlock) {
  const logs = await readProvider.getLogs({ address: PLATFORM_ADDRESS, fromBlock, toBlock });
  return logs.map((log) => platform.interface.parseLog(log)).filter(Boolean);
}

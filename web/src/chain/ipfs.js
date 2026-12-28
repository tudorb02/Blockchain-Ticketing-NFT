// Metadatele sunt scrise de organizatori, deci nu avem încredere în ele:
// acceptăm doar CID-uri, folosim doar textele și React le afișează ca text, nu ca HTML.
const LOCAL_COPY = '/ipfs/'; // fișierele demo, livrate cu aplicația (merg și fără internet)
const SOURCES = [
  LOCAL_COPY,
  '/ipfs-gateway/', // nodul IPFS local, prin serverul Vite
  'https://ipfs.io/ipfs/',
  'https://dweb.link/ipfs/',
];
const TIMEOUT_MS = 8000;
const MAX_TEXT = 2000;

/** CID-ul din ipfs://<CID>, sau null. Orice altă adresă (http, javascript, căi) este refuzată. */
export function parseIpfsUri(uri) {
  const match = /^ipfs:\/\/(b[a-z2-7]{58,}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/.exec(uri ?? '');
  return match && match[1];
}

/** Adresele de la care poate fi încărcată o imagine, în ordinea încercării. */
export function getImageUrls(uri) {
  const cid = parseIpfsUri(uri);
  return cid ? SOURCES.map((source) => source + cid) : [];
}

const cleanText = (value) => (typeof value === 'string' ? value.slice(0, MAX_TEXT) : '');

export function cleanMetadata(json) {
  return {
    description: cleanText(json?.description),
    location: cleanText(json?.location),
    image: parseIpfsUri(json?.image) ? json.image : null,
  };
}

const cache = new Map(); // conținutul unui CID nu se schimbă niciodată

/** Metadatele unui eveniment, sau null dacă lipsesc ori nu pot fi citite. */
export function loadMetadata(uri) {
  const cid = parseIpfsUri(uri);
  if (!cid) return Promise.resolve(null);
  if (!cache.has(cid)) cache.set(cid, fetchMetadata(cid));
  return cache.get(cid);
}

async function fetchMetadata(cid) {
  for (const source of SOURCES) {
    try {
      const response = await fetch(source + cid, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) return cleanMetadata(await response.json());
    } catch {
      // Sursa nu răspunde sau nu a trimis JSON: încercăm următoarea.
    }
  }
  cache.delete(cid); // poate reușește la următoarea vizită
  return null;
}

async function addToIpfs(blob) {
  const body = new FormData();
  body.append('file', blob);
  const response = await fetch('/ipfs-api/add', { method: 'POST', body }).catch(() => null);
  if (!response?.ok) {
    throw new Error('Nodul IPFS local nu răspunde. Pornește IPFS Desktop sau alege „Fără detalii”.');
  }
  return `ipfs://${(await response.json()).Hash}`;
}

/** Urcă afișul și metadatele pe nodul IPFS local. Întoarce adresa ipfs:// a metadatelor. */
export async function uploadMetadata({ name, description, location, poster }) {
  const image = await addToIpfs(poster);
  const metadata = { name, description, image, location };
  return addToIpfs(new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
}

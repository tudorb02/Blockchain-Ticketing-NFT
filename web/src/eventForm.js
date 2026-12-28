import { parseEth } from './format';

const MAX_UINT32 = 4_294_967_295;
const MAX_DAYS_AHEAD = 730;
const MAX_POSTER_BYTES = 2 * 1024 * 1024;

const wholeNumber = (text) => (/^\d{1,10}$/.test(text.trim()) ? Number(text) : NaN);
const toSeconds = (localDate) => Math.floor(new Date(localDate).getTime() / 1000);

/**
 * Verifică formularul de creare cu aceleași reguli ca în contract (InvalidEventParams).
 * Întoarce { errors } cu mesajul fiecărui câmp greșit și { params } pentru createEvent.
 */
export function readEventForm(values, now) {
  const params = {
    name: values.name.trim(),
    metadataURI: '',
    startsAt: toSeconds(values.startsAt),
    endsAt: toSeconds(values.endsAt),
    price: parseEth(values.price),
    capacity: wholeNumber(values.capacity),
    maxPerWallet: wholeNumber(values.maxPerWallet),
    maxResaleBps: wholeNumber(values.maxResalePercent) * 100,
  };
  const isCount = (number) => number >= 1 && number <= MAX_UINT32;

  const errors = {};
  if (!params.name) errors.name = 'Scrie numele evenimentului.';
  if (!(params.startsAt > now)) errors.startsAt = 'Alege o dată și o oră din viitor.';
  if (!(params.endsAt > params.startsAt)) errors.endsAt = 'Alege un sfârșit de după început.';
  else if (params.endsAt > now + MAX_DAYS_AHEAD * 24 * 3600) {
    errors.endsAt = 'Alege un sfârșit în cel mult 2 ani (730 de zile) de acum.';
  }
  if (!params.price) errors.price = 'Scrie un preț mai mare decât 0, de exemplu 0,05.';
  if (!isCount(params.capacity)) errors.capacity = 'Scrie un număr întreg, cel puțin 1.';
  if (!isCount(params.maxPerWallet)) errors.maxPerWallet = 'Scrie un număr întreg, cel puțin 1.';
  if (!(params.maxResaleBps >= 10_000 && params.maxResaleBps <= 12_500)) {
    errors.maxResalePercent = 'Scrie un procent întreg între 100 și 125.';
  }
  return { params, errors };
}

/** Verifică afișul ales pentru IPFS. Întoarce mesajul de eroare sau undefined. */
export function checkPoster(file) {
  if (!file?.size) return 'Alege o imagine pentru afiș.';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'Alege o imagine PNG, JPEG sau WebP.';
  if (file.size > MAX_POSTER_BYTES) return 'Alege o imagine de cel mult 2 MB.';
  return undefined;
}

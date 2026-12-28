/** Starea unui eveniment la ora dată (secunde Unix, ora lanțului). */
export function getEventStatus(event, now) {
  if (event.cancelled) return { key: 'cancelled', text: 'Anulat' };
  if (now >= event.endsAt) return { key: 'ended', text: 'Încheiat' };
  if (now >= event.startsAt) return { key: 'started', text: 'A început' };
  if (event.sold >= event.capacity) return { key: 'sold-out', text: 'Epuizat' };
  return { key: 'on-sale', text: 'Se vând bilete' };
}

const CHECK_IN_OPENS_BEFORE = 2 * 60 * 60;

export const isCheckInOpen = (event, now) => now >= event.startsAt - CHECK_IN_OPENS_BEFORE && now < event.endsAt;

/** Aceeași formulă ca PriceLib.maxResalePrice din contract (rotunjire în jos). */
export const getMaxResalePrice = (event) => (event.price * BigInt(event.maxResaleBps)) / 10_000n;

import { expect, test } from 'vitest';
import { getEventStatus, getMaxResalePrice, isCheckInOpen } from '../../src/eventStatus';

const event = { startsAt: 100_000, endsAt: 110_000, capacity: 2, sold: 1, cancelled: false, price: 101n, maxResaleBps: 12_500 };

test.each([
  ['în vânzare', {}, 99_999, 'on-sale'],
  ['epuizat', { sold: 2 }, 99_999, 'sold-out'],
  ['a început exact la startsAt', {}, 100_000, 'started'],
  ['încheiat exact la endsAt', { sold: 2 }, 110_000, 'ended'],
  ['anulat are prioritate', { cancelled: true }, 120_000, 'cancelled'],
])('%s', (_name, changes, now, key) => expect(getEventStatus({ ...event, ...changes }, now).key).toBe(key));

test('intrarea e deschisă de la 2 ore înainte până la sfârșit', () => {
  expect(isCheckInOpen(event, 100_000 - 7201)).toBe(false);
  expect(isCheckInOpen(event, 100_000 - 7200)).toBe(true);
  expect(isCheckInOpen(event, 109_999)).toBe(true);
  expect(isCheckInOpen(event, 110_000)).toBe(false);
});

test('prețul maxim de revânzare se rotunjește în jos, ca în contract', () => {
  expect(getMaxResalePrice(event)).toBe(126n); // 101 * 1,25 = 126,25
});

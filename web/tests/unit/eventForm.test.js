import { expect, test } from 'vitest';
import { checkPoster, readEventForm } from '../../src/eventForm';

const NOW = new Date('2027-01-10T12:00').getTime() / 1000;
const valid = {
  name: '  Recital  ',
  startsAt: '2027-02-01T20:00',
  endsAt: '2027-02-01T22:00',
  price: '0,05',
  capacity: '100',
  maxPerWallet: '2',
  maxResalePercent: '110',
};
const errorsFor = (changes) => Object.keys(readEventForm({ ...valid, ...changes }, NOW).errors);

test('valorile corecte devin parametrii contractului, cu datele în secunde', () => {
  const { params, errors } = readEventForm(valid, NOW);
  expect(errors).toEqual({});
  expect(params).toEqual({
    name: 'Recital',
    metadataURI: '',
    startsAt: new Date('2027-02-01T20:00').getTime() / 1000,
    endsAt: new Date('2027-02-01T22:00').getTime() / 1000,
    price: 50_000_000_000_000_000n,
    capacity: 100,
    maxPerWallet: 2,
    maxResaleBps: 11_000,
  });
});

test.each([
  ['nume gol', { name: '   ' }, 'name'],
  ['început în trecut', { startsAt: '2027-01-10T11:59' }, 'startsAt'],
  ['început exact acum', { startsAt: '2027-01-10T12:00' }, 'startsAt'],
  ['fără dată de început', { startsAt: '' }, 'startsAt'],
  ['sfârșit egal cu începutul', { endsAt: '2027-02-01T20:00' }, 'endsAt'],
  ['peste 730 de zile', { endsAt: '2029-01-10T12:00' }, 'endsAt'], // 731 de zile
  ['preț zero', { price: '0' }, 'price'],
  ['preț cu litere', { price: 'ieftin' }, 'price'],
  ['capacitate zero', { capacity: '0' }, 'capacity'],
  ['capacitate cu zecimale', { capacity: '1.5' }, 'capacity'],
  ['capacitate peste uint32', { capacity: '4294967296' }, 'capacity'],
  ['limită negativă', { maxPerWallet: '-1' }, 'maxPerWallet'],
  ['revânzare sub 100%', { maxResalePercent: '99' }, 'maxResalePercent'],
  ['revânzare peste 125%', { maxResalePercent: '126' }, 'maxResalePercent'],
])('refuză: %s', (_name, changes, field) => expect(errorsFor(changes)).toContain(field));

test('limitele exacte sunt permise', () => {
  expect(errorsFor({ endsAt: '2029-01-09T12:00' })).toEqual([]); // 730 de zile
  expect(errorsFor({ maxResalePercent: '100' })).toEqual([]);
  expect(errorsFor({ maxResalePercent: '125' })).toEqual([]);
});

test('afișul trebuie să fie o imagine de cel mult 2 MB', () => {
  expect(checkPoster({ size: 0, type: '' })).toMatch(/Alege o imagine pentru/);
  expect(checkPoster({ size: 10, type: 'image/svg+xml' })).toMatch(/PNG, JPEG sau WebP/);
  expect(checkPoster({ size: 3e6, type: 'image/png' })).toMatch(/2 MB/);
  expect(checkPoster({ size: 1e6, type: 'image/webp' })).toBeUndefined();
});

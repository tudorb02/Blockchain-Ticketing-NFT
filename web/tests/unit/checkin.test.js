import { expect, test } from 'vitest';
import { decodeEntryCode, encodeEntryCode } from '../../src/chain/checkin';

const entry = { tokenId: 12n, deadline: 1_900_000_000n, signature: '0x' + 'ab'.repeat(65) };

test('codul de intrare se citește exact cum a fost scris', () => {
  expect(decodeEntryCode(encodeEntryCode(entry))).toEqual(entry);
  expect(decodeEntryCode(`\n ${encodeEntryCode(entry)} \n`)).toEqual(entry);
});

test.each(['', 'bilet:1:2', 'https://exemplu.ro', encodeEntryCode(entry) + 'ff', encodeEntryCode({ ...entry, tokenId: '-1' })])(
  'refuză "%s"',
  (text) => expect(decodeEntryCode(text)).toBeNull(),
);

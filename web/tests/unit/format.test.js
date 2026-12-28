import { describe, expect, test } from 'vitest';
import { countOf, formatEth, formatEthShort, formatUsd, parseEth } from '../../src/format';

test('sumele se afișează cu virgulă și fără zerouri în plus', () => {
  expect(formatEth(10n ** 18n)).toBe('1\u00a0ETH');
  expect(formatEth(62_500_000_000_000_000n)).toBe('0,0625\u00a0ETH');
  expect(formatEth(1n)).toBe('0,000000000000000001\u00a0ETH');
});

test('soldul se taie la 6 zecimale, fără să pară zero când nu e', () => {
  expect(formatEthShort(1_234_567_899_999_999_999n)).toBe('1,234567\u00a0ETH');
  expect(formatEthShort(0n)).toBe('0\u00a0ETH');
  expect(formatEthShort(5n)).toBe('sub 0,000001\u00a0ETH');
});

test('valoarea în dolari pornește de la cenți pe ETH', () => {
  expect(formatUsd(50_000_000_000_000_000n, 312_345n)).toBe('156,17 USD');
});

describe('parseEth', () => {
  test.each([
    ['0,05', 50_000_000_000_000_000n],
    [' 0.05 ', 50_000_000_000_000_000n],
    ['2', 2_000_000_000_000_000_000n],
  ])('%s', (text, wei) => expect(parseEth(text)).toBe(wei));

  test.each(['', 'abc', '-1', '1e3', '0x10', '1.2.3', '1.000,5', '0,1234567890123456789'])(
    'refuză "%s"',
    (text) => expect(parseEth(text)).toBeNull(),
  );
});

test.each([
  [0, '0 bilete'],
  [1, '1 bilet'],
  [2, '2 bilete'],
  [19, '19 bilete'],
  [20, '20 de bilete'],
  [100, '100 de bilete'],
  [101, '101 bilete'],
  [120, '120 de bilete'],
])('acordul cu "de": %i', (number, text) => expect(countOf(number, 'bilet', 'bilete')).toBe(text));

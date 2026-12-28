import { describe, expect, test } from 'vitest';
import platformAbi from '../../src/contracts/TicketPlatform.json';
import { platform } from '../../src/chain/contracts';
import { CONTRACT_ERRORS, describeError } from '../../src/chain/errors';

const errorNames = platformAbi.filter((item) => item.type === 'error').map((item) => item.name);
// Nu pot ajunge la utilizator: apar doar la deploy, la transferul proprietății sau la un atac.
const INTERNAL = ['OwnableInvalidOwner', 'ReentrancyGuardReentrantCall', 'InvalidShortString', 'StringTooLong'];

test('fiecare eroare din contract are un mesaj în română', () => {
  expect(errorNames.filter((name) => !INTERNAL.includes(name) && !CONTRACT_ERRORS[name])).toEqual([]);
});

test('eroarea este decodată din datele brute, oriunde le pune portofelul', () => {
  const data = platform.interface.encodeErrorResult('InvalidResalePrice', [62_500_000_000_000_000n]);
  const expected = 'Prețul nu este permis. Alege o sumă între 0 și 0,0625\u00a0ETH.';
  expect(describeError({ data })).toBe(expected);
  expect(describeError({ info: { error: { data } } })).toBe(expected);
  expect(describeError({ info: { error: { data: { data } } } })).toBe(expected);
});

test('codul refuzat la intrare spune motivul', () => {
  const data = platform.interface.encodeErrorResult('CheckInRejected', [5]);
  expect(describeError({ data })).toMatch(/^Deja folosit\./);
});

describe('erori de portofel și rețea', () => {
  test.each([
    ['refuz în MetaMask', { code: 4001 }, /Ai refuzat/],
    ['refuz prin ethers', { code: 'ACTION_REJECTED' }, /Ai refuzat/],
    ['cerere deja deschisă', { info: { error: { code: -32002 } } }, /deja o cerere deschisă/],
    ['fără ETH', { code: 'INSUFFICIENT_FUNDS' }, /Nu ai destul ETH/],
    ['anulată din MetaMask', { code: 'TRANSACTION_REPLACED' }, /anulată sau înlocuită/],
    ['abandonată de rețea', { code: 'TRANSACTION_DROPPED' }, /a renunțat la tranzacție/],
    ['nonce vechi după repornirea Anvil', { code: 'NONCE_EXPIRED' }, /nu mai sunt sincronizate/],
    ['eșuată în bloc', { code: 'CALL_EXCEPTION', receipt: { status: 0 } }, /Contractul a refuzat/],
    ['nod oprit', new TypeError('Failed to fetch'), /nu răspunde/],
    ['necunoscută', new Error('ceva'), /Ceva nu a mers: ceva/],
  ])('%s', (_name, error, message) => expect(describeError(error)).toMatch(message));
});

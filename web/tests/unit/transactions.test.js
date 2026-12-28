import { beforeEach, expect, test, vi } from 'vitest';
import { makeError } from 'ethers';

const getSigner = vi.hoisted(() => vi.fn());
vi.mock('../../src/chain/provider', () => ({ readProvider: {}, getSigner }));
vi.mock('../../src/chain/events', () => ({ checkNow: vi.fn() }));

import { platform } from '../../src/chain/contracts';
import { addGasMargin, sendTransaction } from '../../src/chain/transactions';

const HASH = '0x' + '11'.repeat(32);
const NEW_HASH = '0x' + '22'.repeat(32);
let tx;
let getTransaction;
let sendToWallet;
let onStatus;

beforeEach(() => {
  tx = { hash: HASH, wait: vi.fn() };
  getTransaction = vi.fn();
  sendToWallet = vi.fn().mockResolvedValue(tx);
  onStatus = vi.fn();
  getSigner.mockResolvedValue({ provider: { getTransaction }, sendTransaction: sendToWallet });
});

const send = () =>
  sendTransaction({ method: 'buyTicket', args: [3], value: 5n }, { from: '0xabc', gasLimit: 120n, onStatus });
const statuses = () => onStatus.mock.calls.map(([state]) => state.status);

test('marja de gas este 20%', () => {
  expect(addGasMargin(100_000n)).toBe(120_000n);
});

test('stările vin în ordine, iar suma și limita de gas ajung la portofel', async () => {
  tx.wait.mockResolvedValue({ hash: HASH });
  expect(await send()).toBe(HASH);
  expect(statuses()).toEqual(['signing', 'sent']);
  expect(sendToWallet).toHaveBeenCalledExactlyOnceWith({
    to: platform.target,
    data: platform.interface.encodeFunctionData('buyTicket', [3]),
    value: 5n,
    gasLimit: 120n,
  });
});

test('accelerată din MetaMask: e tot confirmată, cu noul hash', async () => {
  tx.wait.mockRejectedValue(
    makeError('replaced', 'TRANSACTION_REPLACED', { reason: 'repriced', receipt: { hash: NEW_HASH, status: 1 } }),
  );
  expect(await send()).toBe(NEW_HASH);
});

test('anulată din MetaMask: este o eroare', async () => {
  tx.wait.mockRejectedValue(
    makeError('replaced', 'TRANSACTION_REPLACED', { reason: 'cancelled', receipt: { hash: NEW_HASH, status: 1 } }),
  );
  await expect(send()).rejects.toMatchObject({ code: 'TRANSACTION_REPLACED' });
});

test('întârziată: utilizatorul este anunțat și așteptarea continuă', async () => {
  tx.wait.mockRejectedValueOnce(makeError('timeout', 'TIMEOUT')).mockResolvedValueOnce({ hash: HASH });
  getTransaction.mockResolvedValue({ hash: HASH });
  expect(await send()).toBe(HASH);
  expect(statuses()).toEqual(['signing', 'sent', 'slow']);
});

test('dispărută din rețea: este o eroare, nu o așteptare fără sfârșit', async () => {
  tx.wait.mockRejectedValue(makeError('timeout', 'TIMEOUT'));
  getTransaction.mockResolvedValue(null);
  await expect(send()).rejects.toMatchObject({ code: 'TRANSACTION_DROPPED' });
});

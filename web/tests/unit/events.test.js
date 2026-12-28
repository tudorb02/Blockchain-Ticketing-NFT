import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const provider = vi.hoisted(() => ({ getBlockNumber: vi.fn(), getLogs: vi.fn() }));
vi.mock('../../src/chain/provider', () => ({ readProvider: provider }));

let events;
let platform;
const POLL = 1000; // pollMs pentru Anvil

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  provider.getBlockNumber.mockReset().mockResolvedValue(10);
  provider.getLogs.mockReset().mockResolvedValue([]);
  events = await import('../../src/chain/events');
  ({ platform } = await import('../../src/chain/contracts'));
  events.startFrom(10);
});
afterEach(() => vi.useRealTimers());

const eventCancelled = (id) => platform.interface.encodeEventLog('EventCancelled', [id]);

test('oricâți abonați ar fi, un bloc nou înseamnă o singură cerere de evenimente', async () => {
  const observers = [vi.fn(), vi.fn(), vi.fn()];
  observers.forEach(events.subscribe);
  await vi.advanceTimersByTimeAsync(0);
  expect(provider.getLogs).not.toHaveBeenCalled(); // niciun bloc nou

  provider.getBlockNumber.mockResolvedValue(12);
  provider.getLogs.mockResolvedValue([eventCancelled(7)]);
  await vi.advanceTimersByTimeAsync(POLL);
  expect(provider.getLogs).toHaveBeenCalledTimes(1);
  expect(provider.getLogs.mock.calls[0][0]).toMatchObject({ fromBlock: 9, toBlock: 12 });
  for (const observer of observers) {
    expect(observer).toHaveBeenCalledTimes(1);
    const { logs, missed } = observer.mock.calls[0][0];
    expect(missed).toBe(false);
    expect(logs[0].name).toBe('EventCancelled');
    expect(logs[0].args.eventId).toBe(7n);
  }
});

test('după dezabonarea ultimului observator nu se mai fac cereri', async () => {
  const unsubscribe = events.subscribe(vi.fn());
  await vi.advanceTimersByTimeAsync(POLL * 3);
  unsubscribe();
  const calls = provider.getBlockNumber.mock.calls.length;
  await vi.advanceTimersByTimeAsync(POLL * 20);
  expect(provider.getBlockNumber.mock.calls.length).toBe(calls);
});

test('când nodul cade, cererile se răresc, iar la revenire toți recitesc starea', async () => {
  const observer = vi.fn();
  events.subscribe(observer);
  provider.getBlockNumber.mockRejectedValue(new TypeError('Failed to fetch'));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(observer).toHaveBeenLastCalledWith({ logs: [], missed: false, online: false });
  expect(provider.getBlockNumber.mock.calls.length).toBeLessThan(8); // fără răriri ar fi fost 20

  provider.getBlockNumber.mockResolvedValue(10);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(observer).toHaveBeenLastCalledWith({ logs: [], missed: true, online: true });
});

test.each([
  ['lanțul local a fost repornit', 2],
  ['calculatorul a dormit prea mult', 5000],
])('%s: se cere recitirea completă', async (_name, block) => {
  const observer = vi.fn();
  events.subscribe(observer);
  provider.getBlockNumber.mockResolvedValue(block);
  await vi.advanceTimersByTimeAsync(POLL);
  expect(observer).toHaveBeenCalledWith({ logs: [], missed: true, online: true });
  expect(provider.getLogs).not.toHaveBeenCalled();
});

test('dacă citirea evenimentelor eșuează, intervalul nu se pierde', async () => {
  const observer = vi.fn();
  events.subscribe(observer);
  provider.getBlockNumber.mockResolvedValue(11);
  provider.getLogs.mockRejectedValueOnce(new Error('limită de cereri'));
  await vi.advanceTimersByTimeAsync(POLL * 4);
  expect(observer.mock.calls.map(([message]) => message.missed)).toContain(true);
});

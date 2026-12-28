// Interfața sub încărcare: sute de evenimente și o rafală de cumpărări, cu ferestrele deschise.
import { parseEther } from 'ethers';
import { ACCOUNTS, RPC_URL } from './support/config.mjs';
import { expect, test } from './support/test.js';

const EVENTS = 250;
const PURCHASES = 100;

// Măsoară timpi de reacție, iar pe serverele GitHub aceștia variază prea mult.
test.skip(Boolean(process.env.CI), 'testul de stres rulează doar local');

/** Trimite multe tranzacții odată, fără să aștepte fiecare confirmare. */
async function sendMany(chain, account, count, method, args, value = 0n) {
  const from = ACCOUNTS[account];
  const data = chain.platform.interface.encodeFunctionData(method, args);
  const firstNonce = await chain.provider.getTransactionCount(from);
  await Promise.all(
    Array.from({ length: count }, (_, index) =>
      chain.rpc('eth_sendTransaction', {
        from,
        to: chain.platform.target,
        data,
        value: '0x' + value.toString(16),
        gas: '0x7a120', // 500 000, ca nodul să nu mai estimeze fiecare tranzacție
        nonce: '0x' + (firstNonce + index).toString(16),
      }),
    ),
  );
}

test('250 de evenimente și 100 de cumpărări în rafală', async ({ context, openAs, chain }) => {
  test.setTimeout(90_000);
  const now = await chain.now();
  const template = {
    name: 'Eveniment',
    metadataURI: '',
    startsAt: now + 90_000,
    endsAt: now + 99_000,
    price: parseEther('0.001'),
    capacity: 1000,
    maxPerWallet: 1000,
    maxResaleBps: 11_000,
  };
  await sendMany(chain, 'organizer', EVENTS, 'createEvent', [template]);
  const eventId = await chain.createEvent({ ...template, name: 'Ținta rafalei', startsAt: now + 80_000 });
  expect(await chain.platform.eventCount()).toBe(BigInt(EVENTS + 4));

  const list = await openAs('mihai', '/');
  const details = await openAs('mihai', `/eveniment/${eventId}`);
  const tickets = await openAs('ana', '/biletele-mele');
  await expect(list.getByRole('listitem')).toHaveCount(20); // restul apar la cerere
  await expect(details.getByText('1.000 libere din 1.000')).toBeVisible();
  await expect(tickets.getByText('Niciun bilet în acest cont')).toBeVisible();

  let requests = 0;
  context.on('request', (request) => {
    if (request.url().startsWith(RPC_URL)) requests += 1;
  });
  const startedAt = Date.now();
  const burst = Promise.all([
    sendMany(chain, 'ana', PURCHASES / 2, 'buyTicket', [eventId], template.price),
    sendMany(chain, 'newcomer', PURCHASES / 2, 'buyTicket', [eventId], template.price),
  ]);

  // În timpul rafalei, căutarea trebuie să răspundă imediat, măsurat în pagină.
  const delay = await list.evaluate(async () => {
    const input = document.querySelector('input[type=search]');
    const start = performance.now();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'tinta');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    return performance.now() - start;
  });
  expect(delay).toBeLessThan(300);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await burst;

  await expect(details.getByText('900 libere din 1.000')).toBeVisible();
  await expect(list.getByRole('listitem')).toContainText('900 de locuri libere din 1.000');
  await expect(tickets.getByRole('article')).toHaveCount(PURCHASES / 2);
  expect((await chain.getEvent(eventId)).sold).toBe(BigInt(PURCHASES));

  // Fără avalanșă: cererile depind de timp și de ferestre, nu de numărul de cumpărări.
  await details.waitForTimeout(1500);
  const seconds = (Date.now() - startedAt) / 1000;
  console.log(`${requests} cereri HTTP în ${seconds.toFixed(1)} s, din 3 ferestre; căutarea: ${delay.toFixed(0)} ms`);
  expect(requests / 3 / seconds).toBeLessThan(10);
});

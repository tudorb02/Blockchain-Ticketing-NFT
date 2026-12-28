import { parseEther } from 'ethers';
import { ACCOUNTS, expect, signTransaction, test } from './support/test.js';

const HOUR = 3600;
const localDate = (seconds) => {
  const date = new Date((seconds + 2 * HOUR) * 1000); // iarna, ora României este UTC+2
  return date.toISOString().slice(0, 16);
};
const ownEvent = (page, name) =>
  page.getByRole('region', { name: 'Evenimentele mele' }).getByRole('listitem').filter({ hasText: name });

async function fillEvent(page, chain, changes = {}) {
  const now = await chain.now();
  const values = {
    Nume: 'Gala de iarnă',
    Începe: localDate(now + 5 * HOUR),
    'Se termină': localDate(now + 8 * HOUR),
    'Preț în ETH': '0,25',
    'Număr de bilete': '30',
    'Bilete pentru un cont': '3',
    'Preț maxim la revânzare, în %': '120',
    ...changes,
  };
  for (const [label, value] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(value);
}

test('un organizator publică un eveniment, care apare imediat în program', async ({ openAs, chain }) => {
  const visitor = await openAs('mihai', '/');
  const page = await openAs('organizer', '/organizator');
  await fillEvent(page, chain);
  await page.getByRole('button', { name: 'Publică evenimentul' }).click();
  await signTransaction(page);

  await expect(ownEvent(page, 'Gala de iarnă')).toContainText('0 vândute din 30');
  await expect(page.getByLabel('Nume', { exact: true })).toHaveValue('');
  await expect(visitor.getByRole('heading', { name: 'Gala de iarnă' })).toBeVisible();

  const event = await chain.getEvent(await chain.platform.eventCount());
  expect(event.price).toBe(parseEther('0.25'));
  expect(event.capacity).toBe(30n);
  expect(event.maxPerWallet).toBe(3n);
  expect(event.maxResaleBps).toBe(12_000n);
  expect(event.endsAt - event.startsAt).toBe(3n * 3600n);
});

test('formularul greșit arată fiecare problemă și nu deschide MetaMask', async ({ openAs, chain }) => {
  const page = await openAs('organizer', '/organizator');
  const now = await chain.now();
  await fillEvent(page, chain, {
    Nume: '',
    'Se termină': localDate(now + 731 * 24 * HOUR),
    'Preț în ETH': '0',
    'Preț maxim la revânzare, în %': '130',
  });
  await page.getByRole('button', { name: 'Publică evenimentul' }).click();
  await expect(page.getByLabel('Nume', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Nume', { exact: true })).toHaveAccessibleDescription('Scrie numele evenimentului.');
  await expect(page.getByLabel('Se termină')).toHaveAccessibleDescription(/cel mult 2 ani \(730 de zile\)/);
  await expect(page.getByLabel('Preț în ETH')).toHaveAccessibleDescription(/mai mare decât 0/);
  await expect(page.getByLabel('Preț maxim la revânzare, în %')).toHaveAccessibleDescription(/între 100 și 125\./);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('administratorul aprobă un organizator, căruia îi apare formularul fără reîncărcare', async ({ openAs, chain }) => {
  const newcomer = await openAs('newcomer', '/organizator');
  await expect(newcomer.getByText('Contul tău nu e aprobat ca organizator')).toBeVisible();
  await expect(newcomer.getByText(ACCOUNTS.newcomer)).toBeVisible();
  await expect(newcomer.getByRole('heading', { name: 'Aprobă organizatori' })).toHaveCount(0);

  const admin = await openAs('organizer', '/organizator');
  const address = admin.getByLabel('Adresa contului');
  await address.fill('0x123');
  await admin.getByRole('button', { name: 'Verifică contul' }).click();
  await expect(address).toHaveAccessibleDescription(/Lipește adresa completă/);
  await address.fill(ACCOUNTS.newcomer.toLowerCase());
  await admin.getByRole('button', { name: 'Verifică contul' }).click();
  await expect(admin.getByRole('dialog')).toContainText('Aprobi un organizator');
  await signTransaction(admin);

  await expect(newcomer.getByRole('button', { name: 'Publică evenimentul' })).toBeVisible();
  expect(await chain.platform.isApprovedOrganizer(ACCOUNTS.newcomer)).toBe(true);

  await address.fill(ACCOUNTS.newcomer);
  await admin.getByRole('button', { name: 'Verifică contul' }).click();
  await expect(admin.getByRole('dialog')).toContainText('Retragi aprobarea');
  await signTransaction(admin);
  await expect(newcomer.getByText('Contul tău nu e aprobat ca organizator')).toBeVisible();
});

test('anulare și rambursare în doi pași, la prețul inițial, pentru posesorul actual', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Festival', price: parseEther('0.4') });
  const tokenId = await chain.buy('ana', eventId);
  await chain.send('ana', 'listTicket', [tokenId, parseEther('0.5')]);
  await chain.send('mihai', 'buyResale', [tokenId], parseEther('0.5'));
  const holder = await openAs('mihai', '/biletele-mele');
  await expect(holder.getByRole('article')).toContainText('Valabil');

  const organizer = await openAs('organizer', '/organizator');
  await ownEvent(organizer, 'Festival').getByRole('button', { name: 'Anulează Festival' }).click();
  await expect(organizer.getByRole('dialog')).toContainText('Anularea e definitivă');
  await expect(organizer.getByRole('dialog')).toContainText('0,4 ETH în total');
  await signTransaction(organizer);
  await expect(ownEvent(organizer, 'Festival')).toContainText('Anulat');
  await expect(ownEvent(organizer, 'Festival').getByRole('button')).toHaveCount(0);

  await expect(holder.getByRole('article')).toContainText('Primești înapoi prețul inițial, 0,4 ETH');
  const before = await chain.balance('mihai');
  await holder.getByRole('button', { name: 'Cere banii înapoi' }).click();
  const dialog = holder.getByRole('dialog');
  await expect(dialog).toContainText('Pasul 1 din 2');
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog).toContainText('Pasul 2 din 2');
  await signTransaction(holder);
  await expect(holder.getByRole('article')).toContainText('Rambursat');
  const received = (await chain.balance('mihai')) - before;
  expect(received).toBeGreaterThan(parseEther('0.399'));
  expect(received).toBeLessThan(parseEther('0.4'));
});

test('rambursarea întreruptă după primul pas se reia de la al doilea', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ price: parseEther('0.4') });
  await chain.buy('ana', eventId);
  await chain.send('organizer', 'cancelEvent', [eventId]);
  const page = await openAs('ana', '/biletele-mele');
  await page.getByRole('button', { name: 'Cere banii înapoi' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog).toContainText('Pasul 2 din 2');
  await dialog.getByRole('button', { name: 'Închide' }).click();

  await page.reload();
  await expect(page.getByRole('article')).toContainText('o găsești sus, la „Bani de retras”');
  await page.getByRole('region', { name: 'Bani de retras' }).getByRole('button', { name: 'Retrage' }).click();
  await signTransaction(page);
  await expect(page.getByRole('article')).toContainText('Ai primit înapoi 0,4 ETH');
  expect(await chain.platform.pendingWithdrawals(ACCOUNTS.ana)).toBe(0n);
});

test('după sfârșit, organizatorul își cere încasările și le retrage', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Lansare', price: parseEther('0.5') });
  await chain.buy('ana', eventId);
  await chain.buy('mihai', eventId);
  const page = await openAs('organizer', '/organizator');
  await expect(ownEvent(page, 'Lansare')).toContainText('2 vândute din 10');
  await expect(ownEvent(page, 'Lansare').getByRole('button', { name: /Cere încasările/ })).toHaveCount(0);

  await chain.travel(28 * HOUR);
  await ownEvent(page, 'Lansare').getByRole('button', { name: /Cere încasările/ }).click();
  await signTransaction(page);
  const money = page.getByRole('region', { name: 'Bani de retras' });
  await expect(money).toContainText('1 ETH');
  await expect(ownEvent(page, 'Lansare')).toContainText('încasați');
  await money.getByRole('button', { name: 'Retrage' }).click();
  await signTransaction(page);
  await expect(money).toHaveCount(0);
});

test('un bilet rambursat nu cere din nou retragerea când apar alți bani', async ({ openAs, chain }) => {
  const cancelled = await chain.createEvent({ name: 'Festival', price: parseEther('0.4') });
  const refunded = await chain.buy('ana', cancelled);
  await chain.send('organizer', 'cancelEvent', [cancelled]);
  await chain.send('ana', 'claimRefund', [refunded]);
  await chain.send('ana', 'withdraw');
  const other = await chain.buy('ana', await chain.createEvent({ price: parseEther('0.1') }));
  await chain.send('ana', 'listTicket', [other, parseEther('0.1')]);
  await chain.send('mihai', 'buyResale', [other], parseEther('0.1'));

  const page = await openAs('ana', '/biletele-mele');
  await expect(page.getByRole('region', { name: 'Bani de retras' })).toContainText('0,1 ETH');
  await expect(page.getByRole('article')).toContainText('Rambursat');
  await expect(page.getByRole('article').getByRole('button')).toHaveCount(0);
});

import { parseEther } from 'ethers';
import { ACCOUNTS, expect, signTransaction, test } from './support/test.js';

const HOUR = 3600;
const ticket = (page, tokenId) => page.getByRole('article').filter({ hasText: `Biletul nr. ${tokenId}` });

test('fără cont conectat sau fără bilete, pagina spune ce e de făcut', async ({ openAs }) => {
  const page = await openAs('ana', '/biletele-mele', { authorized: false });
  await expect(page.getByText('Conectează-ți contul')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Conectează MetaMask' }).click();
  await expect(page.getByText('Niciun bilet în acest cont')).toBeVisible();
});

test('revânzarea completă: listare, preț schimbat, cumpărare din altă fereastră, retragerea banilor', async ({
  openAs,
  chain,
}) => {
  const eventId = await chain.createEvent({ name: 'Recital', price: parseEther('0.1') });
  const tokenId = await chain.buy('ana', eventId);
  const seller = await openAs('ana', '/biletele-mele');
  const buyer = await openAs('mihai', `/eveniment/${eventId}`);
  await expect(buyer.getByText('Nimeni nu vinde acum')).toBeVisible();

  // Prețul peste plafon e oprit în formular, cu suma permisă.
  await ticket(seller, tokenId).getByRole('button', { name: 'Vinde biletul' }).click();
  const price = seller.getByLabel('Preț în ETH');
  await price.fill('0,13');
  await seller.getByRole('button', { name: 'Pune la vânzare' }).click();
  await expect(price).toHaveAccessibleDescription(/între 0 și 0,125\sETH/);
  await expect(price).toBeFocused();
  await expect(seller.getByRole('dialog')).toHaveCount(0);

  await price.fill('0,12');
  await seller.getByRole('button', { name: 'Pune la vânzare' }).click();
  await signTransaction(seller);
  await expect(ticket(seller, tokenId)).toContainText('Preț cerut: 0,12 ETH');
  await expect(buyer.getByRole('listitem').filter({ hasText: `Biletul nr. ${tokenId}` })).toContainText('0,12 ETH');

  await ticket(seller, tokenId).getByRole('button', { name: 'Schimbă prețul' }).click();
  await price.fill('0.125');
  await seller.getByRole('button', { name: 'Pune la vânzare' }).click();
  await signTransaction(seller);

  const row = buyer.getByRole('listitem').filter({ hasText: `Biletul nr. ${tokenId}` });
  await expect(row).toContainText('0,125 ETH');
  await expect(buyer.getByText(/primești înapoi doar prețul inițial, 0,1\sETH/)).toBeVisible();
  await row.getByRole('button', { name: /Cumpără/ }).click();
  await expect(buyer.getByRole('dialog')).toContainText('primești înapoi prețul inițial: 0,1 ETH');
  await signTransaction(buyer);
  await expect(buyer.getByText('Nimeni nu vinde acum')).toBeVisible();
  expect((await chain.platform.getTicket(tokenId)).holder).toBe(ACCOUNTS.mihai);

  // Vânzătorul vede banii și dispariția biletului fără să reîncarce pagina.
  await expect(seller.getByText('Niciun bilet în acest cont')).toBeVisible();
  const money = seller.getByRole('region', { name: 'Bani de retras' });
  await expect(money).toContainText('0,125 ETH');
  const before = await chain.balance('ana');
  await money.getByRole('button', { name: 'Retrage' }).click();
  await signTransaction(seller);
  await expect(money).toHaveCount(0);
  const received = (await chain.balance('ana')) - before;
  expect(received).toBeGreaterThan(parseEther('0.124'));
  expect(received).toBeLessThan(parseEther('0.125')); // minus comisionul
});

test('biletul poate fi retras de la vânzare', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const tokenId = await chain.buy('ana', eventId);
  await chain.send('ana', 'listTicket', [tokenId, parseEther('0.1')]);
  const page = await openAs('ana', '/biletele-mele');
  await ticket(page, tokenId).getByRole('button', { name: 'Nu-l mai vinde' }).click();
  await signTransaction(page);
  await expect(ticket(page, tokenId)).toContainText('Valabil');
  expect((await chain.platform.getTicket(tokenId)).listingPrice).toBe(0n);
});

test('propriul bilet apare la revânzare, dar nu poate fi cumpărat', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const tokenId = await chain.buy('ana', eventId);
  await chain.send('ana', 'listTicket', [tokenId, parseEther('0.1')]);
  const page = await openAs('ana', `/eveniment/${eventId}`);
  const row = page.getByRole('listitem').filter({ hasText: `Biletul nr. ${tokenId}` });
  await expect(row).toContainText('Biletul tău');
  await expect(row.getByRole('button')).toHaveCount(0);
});

for (const [name, close] of [
  ['anulat', (chain, eventId) => chain.send('organizer', 'cancelEvent', [eventId])],
  ['încheiat', (chain) => chain.travel(28 * HOUR)],
]) {
  test(`la un eveniment ${name}, biletele listate nu mai apar de vânzare`, async ({ openAs, chain }) => {
    const eventId = await chain.createEvent();
    const tokenId = await chain.buy('ana', eventId);
    await chain.send('ana', 'listTicket', [tokenId, parseEther('0.1')]);
    const eventPage = await openAs('mihai', `/eveniment/${eventId}`);
    const myTickets = await openAs('ana', '/biletele-mele');
    const listing = eventPage.getByRole('listitem').filter({ hasText: `Biletul nr. ${tokenId}` });
    await expect(listing).toBeVisible();
    await expect(ticket(myTickets, tokenId)).toContainText('La vânzare');

    await close(chain, eventId);
    expect((await chain.platform.getTicket(tokenId)).listingPrice).toBeGreaterThan(0n); // contractul îl păstrează
    await expect(listing).toHaveCount(0);
    await expect(ticket(myTickets, tokenId)).not.toContainText('La vânzare');
    await expect(ticket(myTickets, tokenId).getByRole('button', { name: /vind|preț/i })).toHaveCount(0);
  });
}

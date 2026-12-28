import { parseEther } from 'ethers';
import { ACCOUNTS, expect, signTransaction, test } from './support/test.js';

const buyButton = (page) => page.getByRole('button', { name: 'Cumpără biletul' });
const seats = (page) => page.getByText(/libere din/);

test('evenimentele se văd și fără MetaMask', async ({ openAs }) => {
  const page = await openAs(null);
  await expect(page.getByRole('heading', { name: 'Concert în aer liber' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Seară de teatru' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Seară de jazz' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Instalează MetaMask' })).toHaveAttribute('href', /metamask\.io/);
});

test('conectarea arată adresa și soldul, iar schimbarea contului le actualizează', async ({ openAs, chain }) => {
  await chain.rpc('anvil_setBalance', ACCOUNTS.ana, '0x' + parseEther('12.5').toString(16));
  await chain.rpc('anvil_setBalance', ACCOUNTS.mihai, '0x' + parseEther('7.25').toString(16));
  const page = await openAs('ana', '/', { authorized: false });
  await page.getByRole('button', { name: 'Conectează MetaMask' }).click();

  const header = page.getByRole('banner');
  await expect(header).toContainText('0x7099…79C8');
  await expect(header).toContainText('12,5 ETH');

  await page.evaluate((account) => window.testWallet.switchAccount(account), ACCOUNTS.mihai);
  await expect(header).toContainText('0x3C44…93BC');
  await expect(header).toContainText('7,25 ETH');
});

test('refuzul conectării este explicat', async ({ openAs }) => {
  const page = await openAs('ana', '/', { authorized: false });
  await page.evaluate(() => window.testWallet.rejectNext());
  await page.getByRole('button', { name: 'Conectează MetaMask' }).click();
  await expect(page.getByText('Ai refuzat cererea în MetaMask')).toBeVisible();
});

test('cumpărarea: reguli, comision înainte de semnare, stări și bilet în contract', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Recital', price: parseEther('0.4'), capacity: 7, maxPerWallet: 1 });
  const page = await openAs('ana', `/eveniment/${eventId}`);

  await expect(page.getByText('7 libere din 7')).toBeVisible();
  await expect(page.getByText('1 bilet pentru un cont')).toBeVisible();
  await expect(page.getByText('cel mult 0,5 ETH')).toBeVisible();
  await expect(page.getByText('prețul inițial, dacă evenimentul se anulează')).toBeVisible();

  await page.evaluate(() => window.testWallet.hold());
  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  const status = dialog.getByRole('status');
  await expect(status).toContainText('Nimic nu se plătește până nu semnezi');
  await expect(dialog.getByText('0,4 ETH').first()).toBeVisible();
  const gasText = await dialog.locator('dt', { hasText: 'Limită de gas' }).locator('+ dd').textContent();
  const [gas, gasLimit] = gasText.split('→').map((part) => Number(part.replace(/\D/g, '')));
  expect(gas).toBeGreaterThan(21_000);
  expect(gasLimit).toBe(Math.floor(gas * 1.2));

  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(status).toContainText('Aștept semnătura');
  // Cât timp tranzacția e în lucru, nu există buton care să o trimită din nou.
  await expect(dialog.getByRole('button')).toHaveCount(0);
  await page.evaluate(() => window.testWallet.release());
  await expect(status).toContainText('Confirmată');

  const sent = await page.evaluate(() => window.testWallet.sent);
  expect(sent).toHaveLength(1);
  expect(Number(sent[0].gas)).toBe(gasLimit);
  expect(BigInt(sent[0].value)).toBe(parseEther('0.4'));

  const [tokenId] = await chain.platform.ticketsOfEvent(eventId);
  expect((await chain.platform.getTicket(tokenId)).holder).toBe(ACCOUNTS.ana);

  await dialog.getByRole('button', { name: 'Gata' }).click();
  await expect(page.getByText('6 libere din 7')).toBeVisible();
  await expect(page.getByText('Ai cumpărat deja 1 bilet, limita pentru un cont.')).toBeVisible();
  await expect(buyButton(page)).toHaveCount(0);
});

test('semnătura refuzată nu cumpără nimic și se poate reîncerca', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await page.evaluate(() => window.testWallet.rejectNext());
  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog.getByRole('status')).toContainText('Ai refuzat cererea în MetaMask');
  expect((await chain.getEvent(eventId)).sold).toBe(0n);

  await dialog.getByRole('button', { name: 'Încearcă din nou' }).click();
  await signTransaction(page);
  expect((await chain.getEvent(eventId)).sold).toBe(1n);
});

test('fără destul ETH, utilizatorul află înainte să semneze', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ price: parseEther('1') });
  // Ajunge pentru preț, dar nu și pentru comision.
  await chain.rpc('anvil_setBalance', ACCOUNTS.ana, '0x' + (parseEther('1') + 1000n).toString(16));
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('status')).toContainText('Nu ai destul ETH');
  await expect(dialog.getByRole('button', { name: 'Semnează în MetaMask' })).toHaveCount(0);
});

test('ultimul bilet luat de altcineva: motivul din contract apare în română', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ capacity: 1 });
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Semnează în MetaMask' })).toBeVisible();
  await chain.buy('mihai', eventId);
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog.getByRole('status')).toContainText('Nu a mers');
  await dialog.getByRole('button', { name: 'Încearcă din nou' }).click();
  await expect(dialog.getByRole('status')).toContainText('Biletele s-au epuizat');
  await dialog.getByRole('button', { name: 'Închide' }).click();
  await expect(page.getByText('Epuizat.')).toBeVisible();
});

test('două ferestre: cumperi într-una, locurile scad în cealaltă fără reîncărcare', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ capacity: 5 });
  const watcher = await openAs('mihai', `/eveniment/${eventId}`);
  const buyer = await openAs('ana', `/eveniment/${eventId}`);
  await expect(seats(watcher)).toHaveText('5 libere din 5');
  await watcher.evaluate(() => {
    window.notReloaded = true;
  });

  await buyButton(buyer).click();
  await signTransaction(buyer);

  await expect(seats(watcher)).toHaveText('4 libere din 5');
  expect(await watcher.evaluate(() => window.notReloaded)).toBe(true);
});

test('rețeaua greșită este semnalată și se poate schimba', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await page.evaluate(() => window.testWallet.switchChain('0x1'));
  await expect(page.getByText('MetaMask e pe altă rețea.')).toBeVisible();

  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Semnează în MetaMask' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Treci pe Anvil (local)' }).click();
  await signTransaction(page);
  await expect(page.getByText('MetaMask e pe altă rețea.')).toHaveCount(0);
});

test('contul schimbat cu dialogul deschis: nu se poate semna din greșeală cu alt cont', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await buyButton(page).click();
  const dialog = page.getByRole('dialog');
  const sign = dialog.getByRole('button', { name: 'Semnează în MetaMask' });
  await expect(sign).toBeVisible();
  await page.evaluate((account) => window.testWallet.switchAccount(account), ACCOUNTS.mihai);
  await expect(dialog.getByRole('alert')).toContainText('Ai schimbat contul între timp');
  await expect(sign).toHaveCount(0);
});

test('un eveniment inexistent și o pagină inexistentă au mesaje clare', async ({ openAs }) => {
  const page = await openAs(null, '/eveniment/9999');
  await expect(page.getByRole('alert')).toContainText('Evenimentul nu există');
  await page.goto('/altceva');
  await expect(page.getByRole('heading', { name: 'Pagina nu există' })).toBeVisible();
});

test('căutarea găsește și evenimentul afișat mare', async ({ openAs, chain }) => {
  const now = await chain.now();
  for (let index = 0; index < 6; index += 1) await chain.createEvent({ name: `Alt eveniment ${index}` });
  await chain.createEvent({ name: 'Primul din program', startsAt: now + 600, endsAt: now + 1200 });
  const page = await openAs(null);
  await expect(page.getByRole('article').getByRole('heading', { name: 'Primul din program' })).toBeVisible();
  await page.getByLabel('Caută un eveniment').fill('primul');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('listitem')).toContainText('Primul din program');
});

test('butonul Înapoi închide dialogul de plată', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Recital' });
  const page = await openAs('ana', '/');
  await page.getByRole('link', { name: 'Recital' }).click();
  await expect(page).toHaveURL(new RegExp(`/eveniment/${eventId}$`));
  await buyButton(page).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Program' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('după reîncărcare, tranzacția neconfirmată este amintită până intră în bloc', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent();
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await chain.rpc('evm_setAutomine', false);
  try {
    await buyButton(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Semnează în MetaMask' }).click();
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('Trimisă');
    await page.reload();
    await expect(page.getByText('încă așteaptă confirmarea')).toBeVisible();
  } finally {
    await chain.rpc('evm_setAutomine', true);
    await chain.rpc('evm_mine');
  }
  await expect(page.getByText('încă așteaptă confirmarea')).toHaveCount(0);
});

test('cuvintele și prețurile lungi nu ies din pagină pe telefon', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Conferința Interdisciplinară '.padEnd(100, 'x'), price: 123_456_789n });
  await chain.buy('ana', eventId);
  for (const path of [`/eveniment/${eventId}`, '/biletele-mele']) {
    const page = await openAs('ana', path, { viewport: { width: 320, height: 700 } });
    await expect(page.getByRole('heading', { name: /Interdisciplinară/ })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

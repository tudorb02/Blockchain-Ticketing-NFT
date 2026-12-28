import { parseEther } from 'ethers';
import { ACCOUNTS, RPC_URL } from './support/config.mjs';
import { expect, signTransaction, test } from './support/test.js';

const DAY = 24 * 3600;
const CID = 'bafkrei' + 'a'.repeat(52);
const IMAGE_CID = 'bafkrei' + 'b'.repeat(52);
const startPurchase = async (page) => {
  await page.getByRole('button', { name: 'Cumpără biletul' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Semnează în MetaMask' }).click();
};

test('nodul oprit la pornire: mesaj clar și reîncercare', async ({ context, openAs, consoleErrors }) => {
  await context.route(`${RPC_URL}/**`, (route) => route.abort());
  const page = await openAs(null);
  await expect(page.getByRole('alert')).toContainText('Nodul Anvil (local) nu răspunde');
  await context.unroute(`${RPC_URL}/**`);
  await page.getByRole('button', { name: 'Încearcă din nou' }).click();
  await expect(page.getByRole('heading', { name: 'Program' })).toBeVisible();
  consoleErrors.length = 0; // browserul scrie singur cererile eșuate
});

test('nodul căzut în timpul folosirii: avertisment, apoi datele pierdute sunt recuperate', async ({
  context,
  openAs,
  chain,
  consoleErrors,
}) => {
  const eventId = await chain.createEvent({ capacity: 5 });
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await expect(page.getByText('5 libere din 5')).toBeVisible();
  await context.route(`${RPC_URL}/**`, (route) => route.abort());
  await expect(page.getByText('Datele de pe ecran pot fi vechi')).toBeVisible();
  await chain.buy('mihai', eventId); // se întâmplă cât timp pagina nu vede lanțul
  await context.unroute(`${RPC_URL}/**`);
  await expect(page.getByText('4 libere din 5')).toBeVisible();
  await expect(page.getByText('Datele de pe ecran pot fi vechi')).toHaveCount(0);
  consoleErrors.length = 0;
});

test('contractul lipsă de la adresă este explicat', async ({ openAs, chain }) => {
  await chain.rpc('anvil_setCode', chain.platform.target, '0x');
  const page = await openAs('ana');
  await expect(page.getByRole('alert')).toContainText('Contractul lipsește de pe rețea');
  await expect(page.getByRole('alert')).toContainText('npm run sync-contracts');
});

test('preț Chainlink vechi: valoarea în dolari dispare, cumpărarea merge', async ({ openAs, chain }) => {
  const now = await chain.now();
  const eventId = await chain.createEvent({ startsAt: now + 700 * DAY, endsAt: now + 701 * DAY });
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await expect(page.getByText('300,00 USD')).toBeVisible(); // 0,1 ETH la 3000 USD
  await chain.travel(366 * DAY);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cumpără biletul' })).toBeVisible();
  await expect(page.getByText('USD')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cumpără biletul' }).click();
  await signTransaction(page);
  expect((await chain.getEvent(eventId)).sold).toBe(1n);
});

test.describe('tranzacții înlocuite din MetaMask', () => {
  /** Trimite cumpărarea fără să fie minată, apoi o înlocuiește cu alta care are același nonce. */
  async function replacePurchase(page, chain, change) {
    await chain.rpc('evm_setAutomine', false);
    await startPurchase(page);
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('Trimisă');
    const [sent] = await page.evaluate(() => window.testWallet.sent);
    const nonce = await chain.rpc('eth_getTransactionCount', ACCOUNTS.ana, 'latest');
    const fee = '0x' + (50n * 10n ** 9n).toString(16);
    const { to, data, value, gas } = sent;
    await chain.rpc('eth_sendTransaction', {
      from: ACCOUNTS.ana, to, data, value, gas, nonce, maxFeePerGas: fee, maxPriorityFeePerGas: fee, ...change,
    });
    await chain.rpc('evm_mine');
    await chain.rpc('evm_mine');
    await chain.rpc('evm_setAutomine', true);
  }

  test('accelerată: tot confirmată', async ({ openAs, chain }) => {
    const eventId = await chain.createEvent();
    const page = await openAs('ana', `/eveniment/${eventId}`);
    await replacePurchase(page, chain, {});
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('Confirmată');
    expect((await chain.getEvent(eventId)).sold).toBe(1n);
  });

  test('anulată: utilizatorul află că nu a cumpărat', async ({ openAs, chain }) => {
    const eventId = await chain.createEvent();
    const page = await openAs('ana', `/eveniment/${eventId}`);
    await replacePurchase(page, chain, { to: ACCOUNTS.ana, data: '0x', value: '0x0' });
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('anulată sau înlocuită din MetaMask');
    expect((await chain.getEvent(eventId)).sold).toBe(0n);
  });
});

test('fără metadate IPFS, pagina merge și are un afiș desenat', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Fără afiș' });
  const page = await openAs(null, `/eveniment/${eventId}`);
  await expect(page.getByRole('heading', { name: 'Fără afiș' })).toBeVisible();
  await expect(page.locator('.poster--generated')).toBeVisible();
});

test('metadatele rău intenționate sunt doar text, iar imaginile din afara IPFS sunt ignorate', async ({
  context,
  openAs,
  chain,
}) => {
  const description = '<img src=x onerror="window.hacked=true"><script>window.hacked=true</script>';
  await context.route(`**/ipfs/${CID}`, (route) =>
    route.fulfill({ json: { description, image: 'https://exemplu.invalid/urmarire.png', location: 'Aici' } }),
  );
  const external = [];
  context.on('request', (request) => request.url().includes('exemplu.invalid') && external.push(request.url()));
  const eventId = await chain.createEvent({ name: '<b>Nume</b>', metadataURI: `ipfs://${CID}` });
  const page = await openAs(null, `/eveniment/${eventId}`);
  await expect(page.getByText(description)).toBeVisible();
  await expect(page.getByRole('heading', { name: '<b>Nume</b>' })).toBeVisible();
  await expect(page.locator('.poster--generated')).toBeVisible();
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
  expect(external).toEqual([]);
});

test('imaginea care nu se încarcă din nicio sursă e înlocuită cu afișul desenat', async ({
  context,
  openAs,
  chain,
  consoleErrors,
}) => {
  await context.route(`**/ipfs/${CID}`, (route) => route.fulfill({ json: { image: `ipfs://${IMAGE_CID}` } }));
  const tried = [];
  await context.route(`**/*${IMAGE_CID}`, (route) => {
    tried.push(route.request().url());
    return route.fulfill({ status: 404 });
  });
  const eventId = await chain.createEvent({ metadataURI: `ipfs://${CID}` });
  const page = await openAs(null, `/eveniment/${eventId}`);
  await expect(page.locator('.poster--generated')).toBeVisible();
  await expect.poll(() => tried.length).toBe(4); // copia locală, nodul local, două servere publice
  consoleErrors.length = 0;
});

test('crearea cu încărcare pe IPFS: afișul și metadatele ajung în adresa evenimentului', async ({
  context,
  openAs,
  chain,
}) => {
  const uploads = [];
  await context.route('**/ipfs-api/add', (route) => {
    uploads.push(route.request().postDataBuffer()?.toString() ?? '');
    return route.fulfill({ json: { Hash: uploads.length === 1 ? IMAGE_CID : CID } });
  });
  await context.route(`**/ipfs/${CID}`, (route) => route.fulfill({ json: {} }));
  const page = await openAs('organizer', '/organizator');
  await page.getByLabel('Nume', { exact: true }).fill('Vernisaj');
  await page.getByLabel('Începe').fill('2028-05-01T18:00');
  await page.getByLabel('Se termină').fill('2028-05-01T21:00');
  await page.getByLabel('Preț în ETH').fill('0,01');
  await page.getByLabel('Număr de bilete').fill('20');
  await page.getByRole('radio', { name: /nodul meu IPFS/ }).check();
  const poster = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('imagine') };
  await page.getByLabel('Afiș', { exact: true }).setInputFiles(poster);
  await page.getByLabel('Loc', { exact: true }).fill('Galeria');
  await page.getByLabel('Descriere').fill('Pictura');
  await page.getByRole('button', { name: 'Publică evenimentul' }).click();
  await signTransaction(page);

  expect(uploads).toHaveLength(2);
  const event = await chain.getEvent(await chain.platform.eventCount());
  expect(event.metadataURI).toBe(`ipfs://${CID}`);
  expect(event.maxResaleBps).toBe(12_500n); // valoarea implicită din formular
});

test('nodul IPFS oprit: mesajul spune ce e de făcut și nu se deschide nicio plată', async ({
  context,
  openAs,
  consoleErrors,
}) => {
  await context.route('**/ipfs-api/add', (route) => route.fulfill({ status: 500 }));
  const page = await openAs('organizer', '/organizator');
  await page.getByLabel('Nume', { exact: true }).fill('Vernisaj');
  await page.getByLabel('Începe').fill('2028-05-01T18:00');
  await page.getByLabel('Se termină').fill('2028-05-01T21:00');
  await page.getByLabel('Preț în ETH').fill('0,01');
  await page.getByLabel('Număr de bilete').fill('20');
  await page.getByRole('radio', { name: /nodul meu IPFS/ }).check();
  const poster = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('imagine') };
  await page.getByLabel('Afiș', { exact: true }).setInputFiles(poster);
  await page.getByRole('button', { name: 'Publică evenimentul' }).click();
  await expect(page.getByText('Nodul IPFS local nu răspunde. Pornește IPFS Desktop')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  consoleErrors.length = 0;
});

test('proxy-ul IPFS refuză cererile venite din alte site-uri', async ({ request }) => {
  for (const site of ['cross-site', 'same-site', 'none']) {
    const response = await request.post('/ipfs-api/add', {
      multipart: { file: 'text' },
      headers: { 'sec-fetch-site': site },
    });
    expect(response.status(), site).toBe(403);
  }
});

test('contul complet gol primește același mesaj clar', async ({ openAs, chain }) => {
  await chain.rpc('anvil_setBalance', ACCOUNTS.newcomer, '0x0');
  const eventId = await chain.createEvent({ price: parseEther('0.1') });
  const page = await openAs('newcomer', `/eveniment/${eventId}`);
  await page.getByRole('button', { name: 'Cumpără biletul' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Nu ai destul ETH');
});

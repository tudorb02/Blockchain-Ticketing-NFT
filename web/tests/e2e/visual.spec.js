// Teste vizuale: compară paginile cu imaginile aprobate din tests/e2e/imagini.
// După o schimbare voită de design: npx playwright test visual --update-snapshots
import { parseEther } from 'ethers';
import { ACCOUNTS, expect, signTransaction, test } from './support/test.js';

// Fonturile se desenează diferit pe fiecare sistem de operare, iar imaginile sunt făcute pe macOS.
test.skip(Boolean(process.env.CI) || process.platform !== 'darwin', 'imaginile de referință sunt pentru macOS');

const START = Date.UTC(2028, 5, 17, 17) / 1000; // sâmbătă, 17 iunie 2028, ora 20:00 (contractul acceptă cel mult 2 ani)
const FIXED_DATE = { startsAt: START, endsAt: START + 3 * 3600 };
const CONCERT = 'ipfs://bafkreieqsr7dr6gepndhd7wmw5m3orddrhcgwl6xefqy57tshrmqi7phy4';

const SIZES = {
  desktop: { width: 1440, height: 900 },
  mobil: { width: 390, height: 844 },
};

async function capture(page, name, { mask = [], fullPage = true } = {}) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage, mask, maskColor: '#c9d2cd' });
}

// Comisionul depinde de cod și de rețea, deci se schimbă fără să fie o greșeală de design.
const gasRows = (page) => page.locator('.receipt > div', { hasText: /Comision|Limită|Total/ });

test.beforeEach(async ({ chain }) => {
  for (const account of ['organizer', 'ana', 'mihai']) {
    await chain.rpc('anvil_setBalance', ACCOUNTS[account], '0x' + parseEther('100').toString(16));
  }
});

for (const [size, viewport] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test('lista de evenimente', async ({ openAs }) => {
      const page = await openAs('ana', '/', { viewport });
      await expect(page.getByRole('heading', { name: 'Program' })).toBeVisible();
      // Datele evenimentelor demo depind de ziua în care rulează testul.
      await capture(page, `evenimente-${size}`, { mask: [page.locator('.event-row__date, .ticket__when')] });
    });

    test('eveniment și dialogul de plată', async ({ openAs, chain }) => {
      const eventId = await chain.createEvent({ ...FIXED_DATE, name: 'Concert la apus', metadataURI: CONCERT });
      const page = await openAs('ana', `/eveniment/${eventId}`, { viewport });
      await expect(page.getByText('Parcul Central')).toBeVisible();
      await expect(page.getByText('Nimeni nu vinde acum')).toBeVisible();
      await capture(page, `eveniment-${size}`);

      await page.getByRole('button', { name: 'Cumpără biletul' }).click();
      await expect(page.getByRole('button', { name: 'Semnează în MetaMask' })).toBeVisible();
      await capture(page, `plata-${size}`, { fullPage: false, mask: [gasRows(page)] });
    });

    test('biletele mele: valabil, la vânzare, folosit, anulat', async ({ openAs, chain }) => {
      const now = await chain.now();
      const event = await chain.createEvent({ ...FIXED_DATE, name: 'Concert la apus', metadataURI: CONCERT });
      const cancelled = await chain.createEvent({ ...FIXED_DATE, name: 'Film în parc' });
      const tonight = await chain.createEvent({ startsAt: now + 3600, endsAt: now + 7200, name: 'Recital de seară' });
      await chain.buy('ana', cancelled);
      await chain.send('organizer', 'cancelEvent', [cancelled]);
      const used = await chain.buy('ana', tonight);
      await chain.checkIn('ana', used);
      const sold = await chain.buy('ana', event);
      await chain.send('ana', 'listTicket', [sold, parseEther('0.12')]);
      await chain.send('mihai', 'buyResale', [sold], parseEther('0.12'));
      const listed = await chain.buy('ana', event);
      await chain.send('ana', 'listTicket', [listed, parseEther('0.125')]);
      await chain.buy('ana', event);
      await chain.buy('ana', tonight);
      await chain.rpc('anvil_setBalance', ACCOUNTS.ana, '0x' + parseEther('100').toString(16));

      const page = await openAs('ana', '/biletele-mele', { viewport });
      await expect(page.getByRole('article')).toHaveCount(5);
      const tonightDates = page.getByRole('article').filter({ hasText: 'Recital' }).locator('.ticket__when');
      await capture(page, `bilete-${size}`, { mask: [tonightDates] });

      await page.getByRole('button', { name: 'Arată codul de intrare' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Semnează' }).click();
      await expect(page.getByRole('timer')).toBeVisible();
      const changing = page.locator('.entry-code textarea, .entry-code__time, .qr');
      await expect(page.getByRole('dialog')).toHaveScreenshot(`cod-${size}.png`, {
        mask: [changing],
        maskColor: '#c9d2cd',
      });
    });

    test('organizator', async ({ openAs, chain }) => {
      const event = await chain.createEvent({ ...FIXED_DATE, name: 'Concert la apus', metadataURI: CONCERT });
      await chain.buy('ana', event);
      await chain.rpc('anvil_setBalance', ACCOUNTS.organizer, '0x' + parseEther('100').toString(16));
      const page = await openAs('organizer', '/organizator', { viewport });
      await expect(page.getByText('1 vândute din 10')).toBeVisible();
      await page.getByRole('radio', { name: /nodul meu IPFS/ }).check();
      await page.getByRole('button', { name: 'Publică evenimentul' }).click();
      const demoDates = page.locator('.own-event:not(:first-child) h3 + p');
      await capture(page, `organizator-${size}`, { mask: [demoDates] });
    });

    test('intrare: cod valid, poate intra, deja folosit', async ({ openAs, chain }) => {
      const now = await chain.now();
      const event = await chain.createEvent({ startsAt: now + 3600, endsAt: now + 7200, name: 'Recital de seară' });
      const tokenId = await chain.buy('ana', event);
      await chain.rpc('anvil_setBalance', ACCOUNTS.organizer, '0x' + parseEther('100').toString(16));
      const page = await openAs('organizer', '/intrare', { viewport });
      const code = page.getByLabel('Codul de pe telefonul spectatorului');
      await code.fill(await chain.signEntryCode('ana', tokenId));
      await page.getByRole('button', { name: 'Verifică biletul' }).click();
      await expect(page.getByRole('heading', { name: 'Cod valid' })).toBeVisible();
      await capture(page, `intrare-valid-${size}`, { mask: [code] });

      await page.getByRole('button', { name: 'Confirmă intrarea' }).click();
      await signTransaction(page);
      await chain.rpc('anvil_setBalance', ACCOUNTS.organizer, '0x' + parseEther('100').toString(16));
      await chain.rpc('evm_mine');
      await expect(page.getByRole('banner')).toContainText('100 ETH');
      await capture(page, `intrare-confirmata-${size}`, { mask: [code] });

      await page.reload();
      await code.fill(await chain.signEntryCode('ana', tokenId));
      await page.getByRole('button', { name: 'Verifică biletul' }).click();
      await expect(page.getByRole('heading', { name: 'Deja folosit' })).toBeVisible();
      await capture(page, `intrare-folosit-${size}`, { mask: [code] });
    });
  });
}

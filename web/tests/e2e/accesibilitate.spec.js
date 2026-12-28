import AxeBuilder from '@axe-core/playwright';
import { parseEther } from 'ethers';
import { expect, signTransaction, test } from './support/test.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function check(page, name) {
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const summary = violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`);
  expect.soft(summary, name).toEqual([]);
  // La 320 px (zoom 400%) nimic nu trebuie să iasă din ecran.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(overflow, `${name}: derulare orizontală`).toBeLessThanOrEqual(0);
}

for (const width of [1440, 320]) {
  test(`toate paginile respectă WCAG 2.2 AA la ${width} px`, async ({ openAs, chain }) => {
    test.setTimeout(60_000);
    const viewport = { width, height: 900 };
    const now = await chain.now();
    const eventId = await chain.createEvent({ name: 'Recital', startsAt: now + 3600, endsAt: now + 7200 });
    const used = await chain.buy('ana', eventId);
    await chain.checkIn('ana', used);
    const listed = await chain.buy('ana', eventId);
    await chain.send('ana', 'listTicket', [listed, parseEther('0.1')]);
    const cancelled = await chain.createEvent({ name: 'Festival' });
    await chain.buy('ana', cancelled);
    await chain.send('organizer', 'cancelEvent', [cancelled]);

    const page = await openAs('mihai', '/', { viewport });
    await expect(page.getByRole('heading', { name: 'Program' })).toBeVisible();
    await check(page, 'evenimente');

    await page.goto(`/eveniment/${eventId}`);
    await expect(page.getByText(`Biletul nr. ${listed}`).first()).toBeVisible();
    await check(page, 'eveniment');
    await page.getByRole('button', { name: 'Cumpără biletul', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Semnează în MetaMask' })).toBeVisible();
    await check(page, 'plată');
    await page.getByRole('button', { name: 'Semnează în MetaMask' }).click();
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('Confirmată');
    await check(page, 'plată confirmată');

    await page.goto('/pagina-inexistenta');
    await check(page, 'pagină inexistentă');

    const holder = await openAs('ana', '/biletele-mele', { viewport });
    await expect(holder.getByRole('article')).toHaveCount(3);
    await check(holder, 'biletele mele');
    await holder.getByRole('button', { name: 'Schimbă prețul' }).click();
    await holder.getByRole('button', { name: 'Pune la vânzare' }).click();
    await check(holder, 'formular de vânzare greșit');
    await holder.getByRole('button', { name: 'Renunță' }).click();
    await holder.getByRole('button', { name: 'Arată codul de intrare' }).click();
    await holder.getByRole('dialog').getByRole('button', { name: 'Semnează' }).click();
    await expect(holder.getByRole('timer')).toBeVisible();
    await check(holder, 'cod de intrare');
    const code = await holder.getByLabel('Codul ca text').inputValue();

    const organizer = await openAs('organizer', '/organizator', { viewport });
    await organizer.getByRole('radio', { name: /nodul meu IPFS/ }).check();
    await organizer.getByRole('button', { name: 'Publică evenimentul' }).click();
    await check(organizer, 'organizator cu erori');

    await organizer.goto('/intrare');
    const input = organizer.getByLabel('Codul de pe telefonul spectatorului');
    const verify = organizer.getByRole('button', { name: 'Verifică biletul' });
    await input.fill(code);
    await verify.click();
    await expect(organizer.getByRole('heading', { name: 'Cod valid' })).toBeVisible();
    await check(organizer, 'intrare: cod valid');
    await organizer.getByRole('button', { name: 'Confirmă intrarea' }).click();
    await signTransaction(organizer);
    await expect(organizer.getByRole('heading', { name: 'Poate intra' })).toBeVisible();
    await check(organizer, 'intrare: poate intra');
    await organizer.reload();
    await input.fill(code);
    await verify.click();
    await expect(organizer.getByRole('heading', { name: 'Deja folosit' })).toBeVisible();
    await check(organizer, 'intrare: deja folosit');
  });
}

test('se poate cumpăra un bilet doar cu tastatura, iar focusul revine la buton', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ name: 'Recital' });
  const page = await openAs('ana', `/eveniment/${eventId}`);
  const buy = page.getByRole('button', { name: 'Cumpără biletul', exact: true });
  await expect(buy).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Sari la conținut' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(buy).toBeFocused();
  expect(await buy.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');

  await page.keyboard.press('Enter');
  const sign = page.getByRole('button', { name: 'Semnează în MetaMask' });
  await expect(sign).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(buy).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(sign).toBeVisible();
  await page.keyboard.press('Tab'); // de la "Închide" la "Semnează"
  await expect(sign).toBeFocused();
  await page.keyboard.press('Enter');
  const status = page.getByRole('dialog').getByRole('status');
  await expect(status).toContainText('Confirmată');
  await expect(status).toBeFocused(); // butonul „Semnează” a dispărut, dar tastatura nu își pierde locul
  expect((await chain.getEvent(eventId)).sold).toBe(1n);
});

test('la schimbarea paginii, focusul trece la conținutul nou', async ({ openAs }) => {
  const page = await openAs('ana');
  await page.getByRole('link', { name: 'Biletele mele' }).click();
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveTitle('Biletele mele · Cotor');
});

test('când butonul de la care a pornit plata a dispărut, focusul trece la conținut', async ({ openAs, chain }) => {
  const eventId = await chain.createEvent({ maxPerWallet: 1 });
  const page = await openAs('ana', `/eveniment/${eventId}`);
  await page.getByRole('button', { name: 'Cumpără biletul', exact: true }).click();
  await signTransaction(page);
  await expect(page.getByText('limita pentru un cont')).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
});

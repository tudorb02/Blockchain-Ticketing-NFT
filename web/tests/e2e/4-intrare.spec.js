import { fileURLToPath } from 'node:url';
import { parseEther } from 'ethers';
import { expect, signTransaction, test } from './support/test.js';

const HOUR = 3600;
const DAY = 24 * HOUR;
const verdict = (page, title) => page.getByRole('heading', { name: title, exact: true });

/** Eveniment cu intrarea deschisă și un bilet al Anei. */
async function openEntrance(chain, changes) {
  const now = await chain.now();
  const eventId = await chain.createEvent({ name: 'Recital', startsAt: now + HOUR, endsAt: now + 4 * HOUR, ...changes });
  return { eventId, tokenId: await chain.buy('ana', eventId) };
}

async function showCode(page) {
  await page.getByRole('button', { name: 'Arată codul de intrare' }).click();
  await expect(page.getByRole('dialog')).toContainText('Este gratuită și nu este o plată');
  await page.getByRole('dialog').getByRole('button', { name: 'Semnează' }).click();
  await expect(page.getByRole('img', { name: 'Cod QR pentru intrare' })).toBeVisible();
  return page.getByLabel('Codul ca text').inputValue();
}

async function verifyCode(page, code) {
  await page.getByLabel('Codul de pe telefonul spectatorului').fill(code);
  await page.getByRole('button', { name: 'Verifică biletul' }).click();
}

test('intrarea completă: cod semnat, verificare, confirmare, a doua folosire refuzată', async ({ openAs, chain }) => {
  const { tokenId } = await openEntrance(chain);
  const holder = await openAs('ana', '/biletele-mele');
  const door = await openAs('organizer', '/intrare');
  const code = await showCode(holder);
  await expect(holder.getByRole('timer')).toContainText(/Valabil încă (2:00|1:5\d)/);
  expect(await holder.evaluate(() => window.testWallet.sent)).toEqual([]); // semnarea nu trimite tranzacții

  await verifyCode(door, code);
  await expect(verdict(door, 'Cod valid')).toBeVisible();
  await expect(door.getByText('confirmă întâi intrarea')).toBeVisible();
  await expect(door.getByText('Poate intra')).toHaveCount(0);

  await door.getByRole('button', { name: 'Confirmă intrarea' }).click();
  await expect(door.getByText('Poate intra')).toHaveCount(0);
  await signTransaction(door);
  await expect(verdict(door, 'Poate intra')).toBeVisible();
  expect((await chain.platform.getTicket(tokenId)).used).toBe(true);
  await expect(holder.getByRole('dialog')).toContainText('Intrarea a fost confirmată');

  await door.getByRole('button', { name: 'Următorul bilet' }).click();
  await verifyCode(door, code);
  await expect(verdict(door, 'Deja folosit')).toBeVisible();
  await expect(door.getByRole('button', { name: 'Confirmă intrarea' })).toHaveCount(0);

  await holder.getByRole('dialog').getByRole('button', { name: 'Închide' }).click();
  await expect(holder.getByRole('article')).toContainText('Folosit');
});

test('biletul revândut între verificare și confirmare nu lasă pe nimeni să intre', async ({ openAs, chain }) => {
  const { tokenId } = await openEntrance(chain);
  await chain.send('ana', 'listTicket', [tokenId, parseEther('0.1')]);
  const holder = await openAs('ana', '/biletele-mele');
  const door = await openAs('organizer', '/intrare');
  await verifyCode(door, await showCode(holder));
  await door.getByRole('button', { name: 'Confirmă intrarea' }).click();
  const dialog = door.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Semnează în MetaMask' })).toBeVisible();

  await chain.send('mihai', 'buyResale', [tokenId], parseEther('0.1'));
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog.getByRole('status')).toContainText('Nu a mers');
  await dialog.getByRole('button', { name: 'Închide' }).click();
  await expect(verdict(door, 'Codul altcuiva')).toBeVisible();
  await expect(door.getByText('Poate intra')).toHaveCount(0);
});

test('codul expirat este refuzat, iar posesorul poate genera altul', async ({ openAs, chain }) => {
  await openEntrance(chain);
  const holder = await openAs('ana', '/biletele-mele');
  const door = await openAs('organizer', '/intrare');
  const code = await showCode(holder);
  await chain.travel(121);
  await verifyCode(door, code);
  await expect(verdict(door, 'Cod expirat')).toBeVisible();

  // Pe pagina posesorului, numărătoarea folosește ceasul calculatorului.
  await holder.clock.install();
  await holder.reload();
  await showCode(holder);
  await holder.clock.runFor(121_000);
  await expect(holder.getByRole('dialog').getByRole('status')).toContainText('Codul a expirat');
  await expect(holder.getByRole('img', { name: 'Cod QR pentru intrare' })).toHaveCount(0);
  await holder.getByRole('button', { name: 'Semnează un cod nou' }).click();
  await expect(holder.getByRole('img', { name: 'Cod QR pentru intrare' })).toBeVisible();
});

test('refuzul semnăturii este explicat', async ({ openAs, chain }) => {
  await openEntrance(chain);
  const page = await openAs('ana', '/biletele-mele');
  await page.getByRole('button', { name: 'Arată codul de intrare' }).click();
  await page.evaluate(() => window.testWallet.rejectNext());
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Semnează' }).click();
  await expect(dialog.getByRole('status')).toContainText('Ai refuzat cererea în MetaMask');
  await expect(dialog.getByRole('button', { name: 'Semnează' })).toBeEnabled();
});

test('fiecare motiv de refuz are mesajul lui', async ({ openAs, chain }) => {
  const now = await chain.now();
  const signature = '0x' + '11'.repeat(65);
  const { eventId, tokenId } = await openEntrance(chain);
  const farEvent = await chain.createEvent({ startsAt: now + 3 * DAY, endsAt: now + 4 * DAY });
  const farTicket = await chain.buy('ana', farEvent);
  const door = await openAs('organizer', '/intrare');

  await verifyCode(door, 'https://exemplu.ro');
  await expect(door.getByLabel('Codul de pe telefonul spectatorului')).toHaveAccessibleDescription(
    /Acesta nu este un cod de intrare/,
  );
  await verifyCode(door, `bilet:9999:${now + 60}:${signature}`);
  await expect(verdict(door, 'Bilet inexistent')).toBeVisible();
  await verifyCode(door, `bilet:${farTicket}:${now + 60}:${signature}`);
  await expect(verdict(door, 'Prea devreme')).toBeVisible();
  await verifyCode(door, `bilet:${tokenId}:${now + 60}:${signature}`);
  await expect(verdict(door, 'Codul altcuiva')).toBeVisible();
  // Anularea apare singură pe ecran, fără o nouă verificare.
  await chain.send('organizer', 'cancelEvent', [eventId]);
  await expect(verdict(door, 'Eveniment anulat')).toBeVisible();
});

test('alt organizator vede că biletul e valid, dar nu poate confirma intrarea', async ({ openAs, chain }) => {
  await openEntrance(chain);
  const holder = await openAs('ana', '/biletele-mele');
  const stranger = await openAs('mihai', '/intrare');
  await verifyCode(stranger, await showCode(holder));
  await expect(stranger.getByText('Evenimentul e al altui organizator')).toBeVisible();
  await expect(stranger.getByRole('button', { name: 'Confirmă intrarea' })).toHaveCount(0);
});

test('codul QR conține exact codul și poate fi citit cu camera', async ({ context, openAs, chain }) => {
  // Browserul de test nu are cameră, iar BarcodeDetector lipsește pe unele sisteme. Le înlocuim: "camera"
  // filmează codul QR desenat de aplicație, iar jsQR îl citește din imagine, ca un cititor real.
  await context.addInitScript({ path: fileURLToPath(import.meta.resolve('jsqr')) });
  await context.addInitScript(() => {
    window.BarcodeDetector = class {
      async detect(video) {
        const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 640 });
        const drawing = canvas.getContext('2d');
        drawing.drawImage(video, 0, 0);
        const found = window.jsQR(drawing.getImageData(0, 0, 640, 640).data, 640, 640);
        return found ? [{ rawValue: found.data }] : [];
      }
    };
  });
  await openEntrance(chain);
  const holder = await openAs('ana', '/biletele-mele');
  const code = await showCode(holder);
  const qr = await holder.getByRole('img', { name: 'Cod QR pentru intrare' }).screenshot();

  const door = await openAs('organizer', '/intrare');
  await door.evaluate((image) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const picture = new Image();
      picture.src = image;
      await picture.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 640 });
      setInterval(() => canvas.getContext('2d').drawImage(picture, 0, 0, 640, 640), 50);
      window.cameraStream = canvas.captureStream(20);
      return window.cameraStream;
    };
  }, `data:image/png;base64,${qr.toString('base64')}`);
  await door.getByRole('button', { name: 'Scanează cu camera' }).click();
  await expect(verdict(door, 'Cod valid')).toBeVisible();
  await expect(door.getByLabel('Codul de pe telefonul spectatorului')).toHaveValue(code);
  // Camera se oprește după citire.
  expect(await door.evaluate(() => window.cameraStream.getTracks().map((track) => track.readyState))).toEqual(['ended']);
});

test('fără acces la cameră, organizatorul află că poate lipi codul', async ({ context, openAs }) => {
  await context.addInitScript(() => {
    window.BarcodeDetector = class {}; // camera lipsește cu adevărat în browserul de test
  });
  const door = await openAs('organizer', '/intrare');
  await door.getByRole('button', { name: 'Scanează cu camera' }).click();
  await expect(door.getByRole('alert')).toContainText('lipește codul ca text');
});

test('același cod prezentat imediat a doua oară nu mai arată „Poate intra”', async ({ openAs, chain }) => {
  await openEntrance(chain);
  const holder = await openAs('ana', '/biletele-mele');
  const door = await openAs('organizer', '/intrare');
  const code = await showCode(holder);
  await verifyCode(door, code);
  await door.getByRole('button', { name: 'Confirmă intrarea' }).click();
  await signTransaction(door);
  await expect(verdict(door, 'Poate intra')).toBeVisible();

  // Fără „Următorul bilet”: a doua persoană arată o captură a aceluiași cod.
  await door.getByRole('button', { name: 'Verifică biletul' }).click();
  await expect(verdict(door, 'Deja folosit')).toBeVisible();
  await expect(door.getByText('Poate intra')).toHaveCount(0);
});

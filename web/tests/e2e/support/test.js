import { expect, test as base } from '@playwright/test';
import { Chain } from './chain.js';
import { ACCOUNTS, RPC_URL } from './config.mjs';
import { installWallet } from './wallet.js';

export { ACCOUNTS, expect };

export const test = base.extend({
  // Fiecare test pornește de la aceeași stare a lanțului, oricare ar fi ordinea testelor.
  chain: [
    // Playwright cere ca primul argument să fie scris prin destructurare.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const chain = new Chain();
      const snapshot = await chain.rpc('evm_snapshot');
      await use(chain);
      await chain.rpc('evm_revert', snapshot);
      await chain.rpc('evm_setTime', Math.floor(Date.now() / 1000));
      chain.provider.destroy();
    },
    { auto: true },
  ],

  // Orice eroare din consola browserului pică testul. Testele cu erori așteptate o golesc.
  consoleErrors: [
    async ({ context }, use) => {
      const errors = [];
      context.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      context.on('weberror', (error) => errors.push(error.error().message));
      await use(errors);
      expect(errors, 'erori în consola browserului').toEqual([]);
    },
    { auto: true },
  ],

  /** Deschide o fereastră cu MetaMask pe contul dat (sau null = fără MetaMask). */
  openAs: async ({ context }, use) => {
    await use(async (account, path = '/', { authorized = true, viewport } = {}) => {
      const page = await context.newPage();
      if (viewport) await page.setViewportSize(viewport);
      if (account) {
        await page.addInitScript(installWallet, { rpcUrl: RPC_URL, account: ACCOUNTS[account], authorized });
      }
      await page.goto(path);
      return page;
    });
  },
});

/** Semnează tranzacția din dialogul deschis și așteaptă confirmarea. */
export async function signTransaction(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Semnează în MetaMask' }).click();
  await expect(dialog.getByRole('status')).toContainText('Confirmată');
  await dialog.getByRole('button', { name: 'Gata' }).click();
  await expect(dialog).toBeHidden();
}

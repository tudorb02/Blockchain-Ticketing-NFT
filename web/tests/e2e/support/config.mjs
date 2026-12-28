import { fileURLToPath } from 'node:url';

// E2E_SLOT=1, 2… dă porturi și foldere separate, ca mai multe grupuri de teste să ruleze în paralel.
const SLOT = Number(process.env.E2E_SLOT ?? 0);
export const ANVIL_PORT = String(18545 + SLOT);
export const WEB_PORT = String(5199 + SLOT);
export const TEMP_DIR = fileURLToPath(new URL(`../../../.e2e/${SLOT}`, import.meta.url));
export const RPC_URL = `http://127.0.0.1:${ANVIL_PORT}`;

// Conturile publice de test ale Anvil. Primul publică platforma, deci e și administrator.
export const ACCOUNTS = {
  organizer: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  ana: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
  mihai: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
  newcomer: '0x90F79bf6EB2c4f870365E785982E1f101E93b906',
};

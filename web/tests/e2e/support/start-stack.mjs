// Pornește tot ce trebuie testelor: Anvil, contractele și aplicația construită (vite preview).
// Folosește porturi, foldere și o adresă proprii, deci nu atinge fișierele proiectului.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ACCOUNTS, ANVIL_PORT, RPC_URL, WEB_PORT } from './config.mjs';

const web = fileURLToPath(new URL('../../../', import.meta.url));
const contracts = fileURLToPath(new URL('../../../../contracts/', import.meta.url));
const temp = `${web}.e2e`;

const children = [];
const run = (command, args, options) => {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  child.on('exit', (code) => stop(code ?? 1));
  children.push(child);
};
function stop(code) {
  children.forEach((child) => child.kill());
  process.exit(code);
}
process.on('SIGTERM', () => stop(0));
process.on('SIGINT', () => stop(0));

async function waitForNode() {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] });
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await fetch(RPC_URL, { method: 'POST', body, headers: { 'content-type': 'application/json' } })
      .catch(() => null);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Anvil nu a pornit.');
}

mkdirSync(temp, { recursive: true });
rmSync(`${temp}/broadcast`, { recursive: true, force: true });
run('anvil', ['--port', ANVIL_PORT, '--silent']);
await waitForNode();

execFileSync(
  'forge',
  ['script', 'script/Deploy.s.sol', '--rpc-url', RPC_URL, '--broadcast', '--unlocked', '--sender', ACCOUNTS.organizer],
  {
    cwd: contracts,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      FOUNDRY_BROADCAST: `${temp}/broadcast`,
      FOUNDRY_OUT: `${temp}/out`,
      FOUNDRY_CACHE_PATH: `${temp}/cache`,
    },
  },
);
const { transactions } = JSON.parse(readFileSync(`${temp}/broadcast/Deploy.s.sol/31337/run-latest.json`));
const platform = transactions.find((tx) => tx.contractName === 'TicketPlatform' && tx.transactionType === 'CREATE');

const env = {
  ...process.env,
  VITE_CHAIN_ID: '31337',
  VITE_RPC_URL: RPC_URL,
  VITE_PLATFORM_ADDRESS: platform.contractAddress,
};
execFileSync('npx', ['vite', 'build', '--outDir', `${temp}/dist`, '--emptyOutDir', '--logLevel', 'warn'], {
  cwd: web,
  stdio: 'inherit',
  env,
});
run('npx', ['vite', 'preview', '--outDir', `${temp}/dist`, '--port', WEB_PORT, '--strictPort'], { cwd: web, env });

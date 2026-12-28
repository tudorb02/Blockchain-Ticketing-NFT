// Aduce ABI-urile și adresa platformei din contracts/ în aplicație.
//   npm run sync-contracts            -> rețeaua locală Anvil (31337)
//   npm run sync-contracts 11155111   -> Sepolia
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const chainId = process.argv[2] ?? '31337';
const contracts = new URL('../../contracts/', import.meta.url);
const target = new URL('../src/contracts/', import.meta.url);

const readJson = async (url) => JSON.parse(await readFile(url, 'utf8'));
const writeJson = (name, data) => writeFile(new URL(name, target), JSON.stringify(data, null, 2) + '\n');

await mkdir(target, { recursive: true });
for (const name of ['TicketPlatform', 'TicketNFT']) {
  const { abi } = await readJson(new URL(`out/${name}.sol/${name}.json`, contracts));
  await writeJson(`${name}.json`, abi);
}

const run = await readJson(new URL(`broadcast/Deploy.s.sol/${chainId}/run-latest.json`, contracts)).catch(() => {
  console.error(`Nu există niciun deploy pe rețeaua ${chainId}. Rulează întâi scriptul de deploy din contracts/.`);
  process.exit(1);
});
const creation = run.transactions.find((tx) => tx.transactionType === 'CREATE' && tx.contractName === 'TicketPlatform');
const receipt = run.receipts.find((r) => r.transactionHash === creation.hash);

const deployments = await readJson(new URL('deployments.json', target)).catch(() => ({}));
deployments[chainId] = { platform: receipt.contractAddress, deployBlock: Number(receipt.blockNumber) };
await writeJson('deployments.json', deployments);
console.log(`Rețeaua ${chainId}: TicketPlatform la ${receipt.contractAddress}`);

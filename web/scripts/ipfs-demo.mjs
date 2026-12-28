// Pregătește metadatele evenimentelor demo: npm run ipfs-demo
//
// Un CID este amprenta (hash-ul) conținutului. Pentru un fișier de cel mult 256 KiB,
// `ipfs add --cid-version=1` îl păstrează într-un singur bloc "raw", deci
// CID = CIDv1(raw, sha256(octeții fișierului)) și îl putem calcula fără nod IPFS.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { CID } from 'multiformats/cid';
import * as raw from 'multiformats/codecs/raw';
import { create as createDigest } from 'multiformats/hashes/digest';

const SHA2_256 = 0x12;
const MAX_BLOCK = 256 * 1024;
const source = new URL('../ipfs-demo/', import.meta.url);
const target = new URL('../public/ipfs/', import.meta.url);

function cidOf(bytes) {
  if (bytes.length > MAX_BLOCK) throw new Error('Fișierul depășește 256 KiB, deci ar avea alt tip de CID.');
  const digest = createHash('sha256').update(bytes).digest();
  return CID.createV1(raw.code, createDigest(SHA2_256, digest)).toString();
}

async function save(bytes) {
  const cid = cidOf(bytes);
  await writeFile(new URL(cid, target), bytes);
  return cid;
}

await mkdir(target, { recursive: true });
const events = JSON.parse(await readFile(new URL('events.json', source), 'utf8'));
for (const event of events) {
  const imageCid = await save(await readFile(new URL(event.image, source)));
  const metadata = { ...event, image: `ipfs://${imageCid}` };
  const metadataCid = await save(Buffer.from(JSON.stringify(metadata, null, 2)));
  console.log(`${event.name}: ipfs://${metadataCid}`);
}

// Verificare: numele fiecărui fișier trebuie să fie CID-ul conținutului său.
const files = await readdir(target);
for (const name of files) {
  if (cidOf(await readFile(new URL(name, target))) !== name) {
    throw new Error(`Conținutul fișierului ${name} nu corespunde CID-ului.`);
  }
}
console.log(`${files.length} fișiere verificate în public/ipfs.`);

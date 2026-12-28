// Acces direct la contract din teste, fără interfață: pregătește situații și verifică rezultate.
import { readFileSync } from 'node:fs';
import { Contract, JsonRpcProvider, parseEther } from 'ethers';
import { ACCOUNTS, RPC_URL, TEMP_DIR } from './config.mjs';

const readJson = (path) => JSON.parse(readFileSync(path));
const HOUR = 3600;

export class Chain {
  constructor() {
    this.provider = new JsonRpcProvider(RPC_URL, 31337, { staticNetwork: true, cacheTimeout: -1, polling: true });
    this.provider.pollingInterval = 50;
    const { transactions } = readJson(`${TEMP_DIR}/broadcast/Deploy.s.sol/31337/run-latest.json`);
    const { contractAddress } = transactions.find((tx) => tx.contractName === 'TicketPlatform');
    this.platform = new Contract(contractAddress, readJson(new URL('../../../src/contracts/TicketPlatform.json', import.meta.url)), this.provider);
  }

  rpc(method, ...params) {
    return this.provider.send(method, params);
  }

  /** Trimite o tranzacție din contul dat și așteaptă confirmarea. */
  async send(account, method, args = [], value = 0n) {
    const signer = await this.provider.getSigner(ACCOUNTS[account] ?? account);
    const tx = await this.platform.connect(signer)[method](...args, { value });
    return tx.wait();
  }

  async now() {
    return (await this.provider.getBlock('pending')).timestamp;
  }

  /** Mută ceasul lanțului și minează un bloc, ca aplicația să vadă noua oră. */
  async travel(seconds) {
    await this.rpc('evm_increaseTime', seconds);
    await this.rpc('evm_mine');
  }

  /** Creează un eveniment al organizatorului și întoarce id-ul lui. */
  async createEvent(changes = {}) {
    const now = await this.now();
    const params = {
      name: 'Eveniment de test',
      metadataURI: '',
      startsAt: now + 24 * HOUR,
      endsAt: now + 27 * HOUR,
      price: parseEther('0.1'),
      capacity: 10,
      maxPerWallet: 5,
      maxResaleBps: 12_500,
      ...changes,
    };
    await this.send('organizer', 'createEvent', [params]);
    return Number(await this.platform.eventCount());
  }

  /** Cumpără un bilet și întoarce id-ul lui. */
  async buy(account, eventId) {
    const { price } = await this.getEvent(eventId);
    await this.send(account, 'buyTicket', [eventId], price);
    return (await this.platform.ticketsOfEvent(eventId)).at(-1);
  }

  /** Codul de intrare semnat de posesor, ca în aplicație (EIP-712). */
  async signEntryCode(account, tokenId) {
    const deadline = (await this.now()) + 120;
    const signer = await this.provider.getSigner(ACCOUNTS[account]);
    const signature = await signer.signTypedData(
      { name: 'TicketPlatform', version: '1', chainId: 31337, verifyingContract: this.platform.target },
      { CheckIn: [{ name: 'tokenId', type: 'uint256' }, { name: 'deadline', type: 'uint256' }] },
      { tokenId, deadline },
    );
    return `bilet:${tokenId}:${deadline}:${signature}`;
  }

  /** Marchează un bilet ca folosit, cu semnătura posesorului. */
  async checkIn(account, tokenId) {
    const [, , deadline, signature] = (await this.signEntryCode(account, tokenId)).split(':');
    await this.send('organizer', 'checkIn', [tokenId, deadline, signature]);
  }

  getEvent(id) {
    return this.platform.getFunction('getEvent')(id);
  }

  balance(account) {
    return this.provider.getBalance(ACCOUNTS[account]);
  }
}


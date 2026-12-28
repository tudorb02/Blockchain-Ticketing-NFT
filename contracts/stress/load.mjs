// Concurrent load test on a private Anvil: node stress/load.mjs (needs only Foundry on PATH).
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { inspect, isDeepStrictEqual } from 'node:util'

const PORT = 38545
const URL_ = `http://127.0.0.1:${PORT}`
const PROJECT = fileURLToPath(new URL('..', import.meta.url))
const WALLETS = 300
const GAS_PRICE = 100_000_000_000n // fixed and far above the base fee, so no transaction waits for a cheaper block

// First demo event created by Deploy.s.sol.
const EVENT = 1
const SEATS = 100
const PRICE = 50_000_000_000_000_000n
const RESALE_PRICE = (PRICE * 125n) / 100n

// `cast sig` of every function and error used here.
const CALL = {
  buyTicket: '0x67dd74ca',
  listTicket: '0x305a905a',
  buyResale: '0xb54baacf',
  cancelEvent: '0x3f69babd',
  claimRefund: '0x5b7baf64',
  withdraw: '0x3ccfd60b',
  ticketsOfEvent: '0x6ad571c3',
  pendingWithdrawals: '0xf3f43703',
  ownerOf: '0x6352211e',
  nft: '0x47ccca02',
}
const ERROR = {
  '0x52df9fe5': 'SoldOut',
  '0x665c1c57': 'NotListed',
  '0xa85e6f1a': 'AlreadyRefunded',
  '0x5a7f2a10': 'NotTicketHolder',
  '0xd0d04f60': 'NothingToWithdraw',
}

const encode = (name, ...args) =>
  CALL[name] + args.map((arg) => BigInt(arg).toString(16).padStart(64, '0')).join('')
const toAddress = (word) => '0x' + word.slice(-40)

function check(what, actual, wanted) {
  if (!isDeepStrictEqual(actual, wanted)) {
    throw new Error(`${what}: așteptat ${inspect(wanted)}, obținut ${inspect(actual)}`)
  }
}

async function rpc(method, ...params) {
  const response = await fetch(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const { result, error } = await response.json()
  if (error) throw new Error(`${method}: ${error.message}`)
  return result
}
const view = (to, name, ...args) => rpc('eth_call', { to, data: encode(name, ...args) }, 'latest')
const balanceOf = async (address) => BigInt(await rpc('eth_getBalance', address, 'latest'))

const tmp = mkdtempSync(join(tmpdir(), 'ticketing-load-'))
let anvil
process.on('exit', () => {
  anvil?.kill()
  rmSync(tmp, { recursive: true, force: true })
})
process.on('SIGINT', () => process.exit(130))
process.on('SIGTERM', () => process.exit(143))

function startAnvil() {
  // One block per second: transactions pile up and compete inside the same block.
  anvil = spawn('anvil', ['--port', PORT, '--accounts', WALLETS + 1, '--block-time', 1], {
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return new Promise((resolve, reject) => {
    anvil.on('error', () => reject(new Error('Nu găsesc „anvil”. Instalează Foundry și pune-l în PATH.')))
    anvil.on('exit', () => reject(new Error(`Anvil s-a oprit. Verifică dacă portul ${PORT} este liber.`)))
    anvil.stdout.on('data', (text) => String(text).includes('Listening on') && resolve())
  })
}

/** Everything Forge writes goes to the temporary folder, so contracts/broadcast stays untouched. */
function deploy(sender) {
  const args = ['script', 'script/Deploy.s.sol', '--rpc-url', URL_, '--broadcast', '--unlocked', '--sender', sender]
  const { status, error, stdout, stderr } = spawnSync('forge', args, {
    cwd: PROJECT,
    encoding: 'utf8',
    env: {
      ...process.env,
      FOUNDRY_OUT: join(tmp, 'out'),
      FOUNDRY_CACHE_PATH: join(tmp, 'cache'),
      FOUNDRY_BROADCAST: join(tmp, 'broadcast'),
    },
  })
  if (status !== 0) throw new Error(`Publicarea a eșuat.\n${error ?? stdout + stderr}`)
  const run = JSON.parse(readFileSync(join(tmp, 'broadcast/Deploy.s.sol/31337/run-latest.json'), 'utf8'))
  return run.transactions.find((tx) => tx.contractName === 'TicketPlatform').contractAddress
}

const nonces = new Map()
const expected = new Map() // address => the exact balance it must have at the end
const table = []

/** Sends all calls at once, waits until each is mined and returns `{ from, block, error }` for each. */
async function race(phase, calls) {
  const start = performance.now()
  const waiting = new Map()
  let nextBlock = Number(await rpc('eth_blockNumber')) + 1

  const results = await Promise.all(
    calls.map(async ({ from, to, data, value = 0n }) => {
      const nonce = nonces.get(from) ?? 0
      nonces.set(from, nonce + 1)
      const sent = performance.now()
      const hash = await rpc('eth_sendTransaction', {
        from,
        to,
        data,
        value: '0x' + value.toString(16),
        nonce: '0x' + nonce.toString(16),
        gas: '0x61a80', // 400,000: explicit, so losing transactions are mined instead of failing the estimate
        gasPrice: '0x' + GAS_PRICE.toString(16),
      })
      waiting.set(hash, { from, value, sent })
      return hash
    }),
  )

  const done = new Map()
  const deadline = performance.now() + 30_000
  while (done.size < calls.length && performance.now() < deadline) {
    const receipts = await rpc('eth_getBlockReceipts', '0x' + nextBlock.toString(16))
    if (!receipts) {
      await sleep(20)
      continue
    }
    const now = performance.now()
    nextBlock++
    for (const { transactionHash, status, gasUsed, effectiveGasPrice, blockNumber } of receipts) {
      const tx = waiting.get(transactionHash)
      if (!tx) continue
      const ok = status === '0x1'
      const paid = BigInt(gasUsed) * BigInt(effectiveGasPrice) + (ok ? tx.value : 0n)
      expected.set(tx.from, expected.get(tx.from) - paid)
      done.set(transactionHash, { from: tx.from, ok, block: blockNumber, latency: now - tx.sent })
    }
  }
  const seconds = (performance.now() - start) / 1000
  check(`${phase}, tranzacții minate`, done.size, calls.length)

  const outcomes = results.map((hash) => done.get(hash))
  await Promise.all(
    results.map(async (hash, i) => {
      if (outcomes[i].ok) return
      const { output } = await rpc('debug_traceTransaction', hash, { tracer: 'callTracer' })
      outcomes[i].error = ERROR[output?.slice(0, 10)] ?? output
    }),
  )

  const latencies = outcomes.map((o) => o.latency).sort((a, b) => a - b)
  const percentile = (p) => Math.round(latencies[Math.ceil(p * latencies.length) - 1])
  const succeeded = outcomes.filter((o) => o.ok).length
  table.push({
    Etapa: phase,
    Tranzacții: calls.length,
    Reușite: succeeded,
    Respinse: calls.length - succeeded,
    'Tranz./s': Math.round(calls.length / seconds),
    'p50 (ms)': percentile(0.5),
    'p95 (ms)': percentile(0.95),
    Blocuri: new Set(outcomes.map((o) => o.block)).size,
  })
  return outcomes
}

/** `{ ok: 100, SoldOut: 200 }` */
function count(outcomes) {
  const counts = {}
  for (const { ok, error } of outcomes) counts[ok ? 'ok' : error] = (counts[ok ? 'ok' : error] ?? 0) + 1
  return counts
}

async function main() {
  await startAnvil()
  const [organizer, ...wallets] = await rpc('eth_accounts')
  console.log('Public contractele pe un Anvil separat...')
  const platform = deploy(organizer)
  const nft = toAddress(await view(platform, 'nft'))
  nonces.set(organizer, Number(await rpc('eth_getTransactionCount', organizer, 'latest')))
  for (const account of [organizer, ...wallets]) expected.set(account, await balanceOf(account))

  const call = (from, value, name, ...args) => ({ from, to: platform, value, data: encode(name, ...args) })
  const earn = (account, amount) => expected.set(account, expected.get(account) + amount)
  const holders = (ids) => Promise.all(ids.map(async (id) => toAddress(await view(nft, 'ownerOf', id))))

  // 300 wallets, 100 seats.
  const sale = await race(
    'Cursa pentru locuri',
    wallets.map((wallet) => call(wallet, PRICE, 'buyTicket', EVENT)),
  )
  check('Cursa pentru locuri', count(sale), { ok: SEATS, SoldOut: WALLETS - SEATS })
  const words = (await view(platform, 'ticketsOfEvent', EVENT)).slice(2).match(/.{64}/g)
  const ids = words.slice(2).map((word) => Number('0x' + word)) // after the array offset and length
  check('Bilete emise', ids.length, SEATS)
  const winners = sale.filter((o) => o.ok).map((o) => o.from)
  check('Deținătorii biletelor', (await holders(ids)).sort(), winners.toSorted())
  check('Soldul contractului după vânzare', await balanceOf(platform), PRICE * BigInt(SEATS))

  // 10 listed tickets, 20 buyers for each: everyone who found no seat tries.
  const listed = ids.slice(0, 10)
  const sellers = await holders(listed)
  const listing = await race(
    'Punere la vânzare',
    listed.map((id, i) => call(sellers[i], 0n, 'listTicket', id, RESALE_PRICE)),
  )
  check('Punere la vânzare', count(listing), { ok: listed.length })
  const losers = sale.filter((o) => !o.ok).map((o) => o.from)
  const resale = await race(
    'Cursa la revânzare',
    losers.map((buyer, i) => call(buyer, RESALE_PRICE, 'buyResale', listed[i % listed.length])),
  )
  check('Cursa la revânzare', count(resale), { ok: listed.length, NotListed: losers.length - listed.length })
  const owners = await holders(ids)
  listed.forEach((_, i) => {
    const won = resale.filter((o, j) => o.ok && j % listed.length === i).map((o) => o.from)
    check('Câștigătorul biletului revândut', won, [owners[i]])
  })
  check(
    'Soldul contractului după revânzare',
    await balanceOf(platform),
    PRICE * BigInt(SEATS) + RESALE_PRICE * BigInt(listed.length),
  )

  // Every holder claims twice and withdraws twice, while others try to claim tickets that are not theirs.
  const cancel = await race('Anulare', [call(organizer, 0n, 'cancelEvent', EVENT)])
  check('Anulare', count(cancel), { ok: 1 })
  const outsiders = wallets.filter((wallet) => !owners.includes(wallet)).slice(0, SEATS)
  const refunds = await race('Rambursări și retrageri', [
    ...ids.flatMap((id, i) => [
      call(owners[i], 0n, 'claimRefund', id),
      call(owners[i], 0n, 'claimRefund', id),
      call(outsiders[i], 0n, 'claimRefund', id),
      call(owners[i], 0n, 'withdraw'),
      call(owners[i], 0n, 'withdraw'),
    ]),
    ...sellers.map((seller) => call(seller, 0n, 'withdraw')),
  ])
  check('Rambursări și retrageri', count(refunds), {
    ok: 2 * SEATS + sellers.length,
    AlreadyRefunded: SEATS,
    NotTicketHolder: SEATS,
    NothingToWithdraw: SEATS,
  })
  owners.forEach((owner) => earn(owner, PRICE))
  sellers.forEach((seller) => earn(seller, RESALE_PRICE))

  // Exact accounting, to the wei: payments, gas and withdrawals explain every balance.
  check('Soldul final al contractului', await balanceOf(platform), 0n)
  for (const [account, balance] of expected) {
    check(`Soldul contului ${account}`, await balanceOf(account), balance)
    check(`Bani neretrași pentru ${account}`, BigInt(await view(platform, 'pendingWithdrawals', account)), 0n)
  }
}

try {
  await main()
  console.table(table)
  console.log('Totul este corect: nicio tranzacție pierdută, niciun loc vândut de două ori, contractul a rămas cu 0 ETH.')
  process.exit(0)
} catch (error) {
  if (table.length) console.table(table)
  console.error(`EȘEC: ${error.message}`)
  process.exit(1)
}

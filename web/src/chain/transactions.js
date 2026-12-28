import { isError } from 'ethers';
import { platform } from './contracts';
import { checkNow } from './events';
import { getSigner, readProvider } from './provider';

const DROPPED_CHECK_MS = 60_000;

export const addGasMargin = (gas) => (gas * 120n) / 100n;

/**
 * Estimează costul înainte de semnare. Dacă tranzacția ar eșua, nodul o spune aici,
 * deci utilizatorul află motivul fără să plătească gas.
 */
export async function estimateCost({ method, args = [], value = 0n }, from) {
  const [gas, fees, balance] = await Promise.all([
    platform[method].estimateGas(...args, { from, value }),
    readProvider.getFeeData(),
    readProvider.getBalance(from),
  ]);
  const gasLimit = addGasMargin(gas);
  return {
    gas,
    gasLimit,
    fee: gas * fees.gasPrice,
    canAfford: balance >= value + gasLimit * (fees.maxFeePerGas ?? fees.gasPrice),
  };
}

/**
 * Trimite tranzacția și anunță fiecare stare prin onStatus:
 *   signing -> sent (cu hash) -> [slow] -> rezolvat (confirmată) sau eroare (eșuată)
 */
export async function sendTransaction({ method, args = [], value = 0n }, { from, gasLimit, onStatus }) {
  onStatus({ status: 'signing' });
  const signer = await getSigner(from);
  // Nu apelăm direct platform.connect(signer)[method](): răspunsul acela pierde blocul de start,
  // iar tx.wait() nu ar mai observa o tranzacție accelerată sau anulată din MetaMask.
  const tx = await signer.sendTransaction(await platform[method].populateTransaction(...args, { value, gasLimit }));
  onStatus({ status: 'sent', hash: tx.hash });
  const hash = await waitForConfirmation(tx, signer.provider, onStatus);
  checkNow(); // paginile se actualizează imediat, prin evenimentele contractului
  return hash;
}

/** Tranzacția a fost trimisă, dar nu e încă într-un bloc. */
export async function isPending(hash) {
  const tx = await readProvider.getTransaction(hash);
  return tx !== null && tx.blockNumber === null;
}

async function waitForConfirmation(tx, provider, onStatus) {
  for (;;) {
    try {
      return (await tx.wait(1, DROPPED_CHECK_MS)).hash;
    } catch (error) {
      // "Accelerată" din MetaMask: aceeași tranzacție, cu alt hash și comision mai mare.
      if (isError(error, 'TRANSACTION_REPLACED') && error.reason === 'repriced' && error.receipt.status === 1) {
        return error.receipt.hash;
      }
      if (!isError(error, 'TIMEOUT')) throw error;
      if ((await provider.getTransaction(tx.hash)) === null) {
        throw Object.assign(new Error('Transaction dropped'), { code: 'TRANSACTION_DROPPED' });
      }
      onStatus({ status: 'slow', hash: tx.hash });
    }
  }
}

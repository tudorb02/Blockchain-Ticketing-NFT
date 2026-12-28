import { formatEth, formatUsd } from '../format';
import { useChain } from '../state/ChainProvider';
import { WITHDRAW_STEP } from '../state/usePendingMoney';
import { useTransaction } from './TransactionDialog';

/** Suma din contract care așteaptă să fie retrasă. Nu apare când nu e nimic de retras. */
export default function PendingMoney({ amount }) {
  const { centsPerEth } = useChain();
  const openTransaction = useTransaction();
  if (!amount) return null;
  return (
    <section className="money" aria-labelledby="money-title">
      <div>
        <h2 id="money-title">Bani de retras</h2>
        <p>Din vânzări, rambursări sau încasări. Stau în contract până îi retragi.</p>
      </div>
      <p className="price">
        {formatEth(amount)}
        {centsPerEth !== null && <small>{formatUsd(amount, centsPerEth)}</small>}
      </p>
      <button
        type="button"
        className="button"
        onClick={() =>
          openTransaction({
            title: `Retragi ${formatEth(amount)}`,
            done: 'Banii sunt în contul tău.',
            steps: [WITHDRAW_STEP],
          })
        }
      >
        Retrage
      </button>
    </section>
  );
}

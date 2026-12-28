import { platform } from '../chain/contracts';
import { useChainData } from './useChainData';

// Fiecare eveniment care schimbă suma de retras a unui cont, cu argumentul care spune al cui e contul.
const ACCOUNT_ARGUMENT = {
  TicketResold: 'seller',
  RefundClaimed: 'holder',
  ProceedsClaimed: 'organizer',
  Withdrawn: 'account',
};

/** Banii pe care contul îi poate retrage din contract. undefined cât timp se încarcă. */
export function usePendingMoney(account) {
  const { data } = useChainData(
    () => platform.pendingWithdrawals(account),
    `pending-${account}`,
    (log) => ACCOUNT_ARGUMENT[log.name] !== undefined && log.args[ACCOUNT_ARGUMENT[log.name]] === account,
  );
  return data;
}

export const WITHDRAW_STEP = { label: 'Retragi banii în contul tău', method: 'withdraw' };

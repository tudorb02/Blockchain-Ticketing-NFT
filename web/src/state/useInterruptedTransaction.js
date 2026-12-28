import { useEffect, useState } from 'react';
import { subscribe } from '../chain/events';
import { isPending } from '../chain/transactions';

const KEY = 'tranzactie-trimisa';

// Dialogul de plată dispare la reîncărcarea paginii. Ținem minte tranzacția trimisă din această fereastră,
// ca utilizatorul să nu o trimită a doua oară.
export const rememberTransaction = (hash) => sessionStorage.setItem(KEY, hash);
export const forgetTransaction = () => sessionStorage.removeItem(KEY);

/** true cât timp o tranzacție trimisă înainte de reîncărcare nu a intrat într-un bloc. */
export function useInterruptedTransaction() {
  const [hash] = useState(() => sessionStorage.getItem(KEY));
  const [isWaiting, setIsWaiting] = useState(false);

  useEffect(() => {
    if (!hash) return undefined;
    let active = true;
    let unsubscribe = () => {};
    const check = async () => {
      const pending = await isPending(hash);
      if (!active) return;
      setIsWaiting(pending);
      if (pending) return;
      unsubscribe();
      if (sessionStorage.getItem(KEY) === hash) forgetTransaction();
    };
    const ignore = () => {}; // nodul nu răspunde: antetul arată deja asta, iar verificarea se reia la blocul următor
    unsubscribe = subscribe(({ online }) => online && check().catch(ignore));
    check().catch(ignore);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [hash]);

  return isWaiting;
}

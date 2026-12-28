import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getAddress } from 'ethers';
import { CHAIN_ID } from '../chain/config';
import { describeError } from '../chain/errors';
import { subscribe } from '../chain/events';
import {
  getAuthorizedAccounts,
  getWalletChainId,
  hasWallet,
  readProvider,
  requestAccounts,
  switchNetwork,
  watchWallet,
} from '../chain/provider';

const WalletContext = createContext(null);
export const useWallet = () => useContext(WalletContext);

const firstAccount = (accounts) => (accounts.length > 0 ? getAddress(accounts[0]) : null);

export function WalletProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [balance, setBalance] = useState(null); // { account, wei }
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!hasWallet()) return undefined;
    // Dacă utilizatorul a aprobat deja site-ul, îl reconectăm fără să deschidem MetaMask.
    getAuthorizedAccounts().then((accounts) => setAccount(firstAccount(accounts)), () => {});
    getWalletChainId().then(setChainId, () => {});
    return watchWallet({
      onAccounts: (accounts) => setAccount(firstAccount(accounts)),
      onChain: setChainId,
    });
  }, []);

  useEffect(() => {
    if (!account) return undefined;
    let active = true;
    const load = () =>
      readProvider.getBalance(account).then(
        (wei) => active && setBalance({ account, wei }),
        () => {}, // nodul nu răspunde: antetul arată deja asta
      );
    load();
    const unsubscribe = subscribe(({ online }) => online && load());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [account]);

  const attempt = useCallback(async (action) => {
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(describeError(failure));
    }
  }, []);

  const connect = useCallback(
    () =>
      attempt(async () => {
        setAccount(firstAccount(await requestAccounts()));
        if ((await getWalletChainId()) !== CHAIN_ID) await switchNetwork();
        setChainId(await getWalletChainId());
      }),
    [attempt],
  );

  const value = {
    hasWallet: hasWallet(),
    account,
    balance: balance?.account === account ? balance?.wei : undefined,
    isWrongNetwork: account !== null && chainId !== null && chainId !== CHAIN_ID,
    error,
    connect,
    fixNetwork: () => attempt(switchNetwork),
  };
  return <WalletContext value={value}>{children}</WalletContext>;
}

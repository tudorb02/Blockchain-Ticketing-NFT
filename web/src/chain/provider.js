import { BrowserProvider, JsonRpcProvider, toQuantity } from 'ethers';
import { CHAIN_ID, NETWORK, RPC_URL } from './config';

// Citirile merg direct la nod, deci site-ul funcționează și fără MetaMask.
// ethers grupează citirile făcute în același timp într-o singură cerere HTTP.
export const readProvider = new JsonRpcProvider(RPC_URL, CHAIN_ID, {
  staticNetwork: true, // rețeaua e cunoscută, nu o mai întrebăm la fiecare cerere
  cacheTimeout: -1, // vrem mereu starea curentă, nu un răspuns ținut minte
});

export const hasWallet = () => Boolean(window.ethereum);

const walletRequest = (method, params) => window.ethereum.request({ method, params });

/** Conturile deja autorizate, fără să deschidă MetaMask. */
export const getAuthorizedAccounts = () => walletRequest('eth_accounts');

/** Deschide MetaMask și cere acces la conturi. */
export const requestAccounts = () => walletRequest('eth_requestAccounts');

export const getWalletChainId = async () => Number(await walletRequest('eth_chainId'));

export async function switchNetwork() {
  const chainId = toQuantity(CHAIN_ID);
  try {
    await walletRequest('wallet_switchEthereumChain', [{ chainId }]);
  } catch (error) {
    const code = error?.data?.originalError?.code ?? error?.code;
    if (code !== 4902) throw error; // 4902 = MetaMask nu cunoaște rețeaua
    await walletRequest('wallet_addEthereumChain', [
      {
        chainId,
        chainName: NETWORK.name,
        rpcUrls: [RPC_URL],
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        blockExplorerUrls: NETWORK.explorerUrl ? [NETWORK.explorerUrl] : undefined,
      },
    ]);
  }
}

/** Semnatarul pentru contul dat. Provider nou de fiecare dată, ca să nu păstreze rețeaua veche. */
export function getSigner(account) {
  const provider = new BrowserProvider(window.ethereum);
  provider.pollingInterval = NETWORK.pollMs;
  return provider.getSigner(account);
}

/** Anunță schimbarea contului și a rețelei. Întoarce funcția de dezabonare. */
export function watchWallet({ onAccounts, onChain }) {
  if (!hasWallet()) return () => {};
  const handleChain = (chainId) => onChain(Number(chainId));
  window.ethereum.on('accountsChanged', onAccounts);
  window.ethereum.on('chainChanged', handleChain);
  return () => {
    window.ethereum.removeListener('accountsChanged', onAccounts);
    window.ethereum.removeListener('chainChanged', handleChain);
  };
}

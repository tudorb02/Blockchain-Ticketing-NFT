import { ZeroAddress } from 'ethers';
import deployments from '../contracts/deployments.json';

const env = import.meta.env;

const NETWORKS = {
  31337: {
    name: 'Anvil (local)',
    rpcUrl: 'http://127.0.0.1:8545',
    explorerUrl: null,
    pollMs: 1000,
  },
  11155111: {
    name: 'Sepolia',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    explorerUrl: 'https://sepolia.etherscan.io',
    pollMs: 6000, // un bloc apare la 12 secunde
  },
};

export const CHAIN_ID = Number(env.VITE_CHAIN_ID || 31337);
export const NETWORK = NETWORKS[CHAIN_ID];
export const RPC_URL = env.VITE_RPC_URL || NETWORK.rpcUrl;

// VITE_PLATFORM_ADDRESS e folosită de testele e2e, care publică propriul contract.
// Fără nicio adresă folosim adresa zero: verificarea de la pornire va spune că nu există contract.
export const PLATFORM_ADDRESS =
  env.VITE_PLATFORM_ADDRESS || deployments[CHAIN_ID]?.platform || ZeroAddress;

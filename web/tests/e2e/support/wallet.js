// Portofel de test: se comportă ca window.ethereum din MetaMask, dar trimite cererile la Anvil,
// care semnează pentru conturile lui. Rulează doar în teste, în pagina deschisă de Playwright.
export function installWallet({ rpcUrl, account, authorized }) {
  const listeners = { accountsChanged: new Set(), chainChanged: new Set() };
  const emit = (name, value) => listeners[name].forEach((listener) => listener(value));
  const state = { account, authorized, chainId: '0x7a69', rejectNext: false, hold: null, sent: [] };

  const rejection = () => Object.assign(new Error('User rejected the request.'), { code: 4001 });

  async function relay(method, params) {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const { result, error } = await response.json();
    if (error) throw Object.assign(new Error(error.message), error);
    return result;
  }

  /** Cererile pentru care MetaMask deschide o fereastră: pot fi refuzate sau lăsate în așteptare. */
  async function askUser() {
    if (state.hold) await state.hold;
    if (state.rejectNext) {
      state.rejectNext = false;
      throw rejection();
    }
  }

  const handlers = {
    eth_accounts: () => (state.authorized ? [state.account] : []),
    async eth_requestAccounts() {
      if (!state.authorized) await askUser();
      state.authorized = true;
      return [state.account];
    },
    eth_chainId: () => state.chainId,
    async wallet_switchEthereumChain([{ chainId }]) {
      await askUser();
      state.chainId = chainId;
      emit('chainChanged', chainId);
      return null;
    },
    async eth_sendTransaction([tx]) {
      state.sent.push(tx);
      if (tx.from.toLowerCase() !== state.account.toLowerCase()) {
        throw Object.assign(new Error('Account not authorized'), { code: 4100 });
      }
      await askUser();
      return relay('eth_sendTransaction', [tx]);
    },
    async eth_signTypedData_v4(params) {
      await askUser();
      return relay('eth_signTypedData_v4', params);
    },
  };

  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params = [] }) => (handlers[method] ? handlers[method](params) : relay(method, params)),
    on: (name, listener) => listeners[name]?.add(listener),
    removeListener: (name, listener) => listeners[name]?.delete(listener),
  };

  // Comenzi pentru teste, ca și cum utilizatorul ar apăsa în MetaMask.
  window.testWallet = {
    sent: state.sent,
    rejectNext() {
      state.rejectNext = true;
    },
    hold() {
      state.hold = new Promise((resolve) => {
        window.testWallet.release = () => {
          state.hold = null;
          resolve();
        };
      });
    },
    switchAccount(next) {
      state.account = next;
      emit('accountsChanged', [next]);
    },
    switchChain(chainId) {
      state.chainId = chainId;
      emit('chainChanged', chainId);
    },
  };
}

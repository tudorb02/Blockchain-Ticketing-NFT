import { createContext, useContext, useEffect, useState } from 'react';
import { parseEther } from 'ethers';
import { getChainTime } from '../chain/checkin';
import { NETWORK, PLATFORM_ADDRESS, RPC_URL } from '../chain/config';
import { isPlatformDeployed, platform } from '../chain/contracts';
import { startFrom, subscribe } from '../chain/events';
import { readProvider } from '../chain/provider';
import Message from '../components/Message';

const ChainContext = createContext(null);
export const useChain = () => useContext(ChainContext);

const TICK_MS = 15_000;
const PRICE_REFRESH_MS = 60_000;

/**
 * Verifică nodul și contractul la pornire, apoi oferă paginilor:
 *  - online: nodul răspunde
 *  - now: ora lanțului, în secunde (pe Anvil poate diferi de ora calculatorului)
 *  - centsPerEth: prețul Chainlink, sau null când nu e disponibil
 */
export function ChainProvider({ children }) {
  const [startup, setStartup] = useState('checking'); // checking | ready | no-node | no-contract
  const [attempt, setAttempt] = useState(0);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(null);
  const [centsPerEth, setCentsPerEth] = useState(null);

  useEffect(() => {
    Promise.all([isPlatformDeployed(), readProvider.getBlockNumber(), getChainTime()]).then(
      ([deployed, block, time]) => {
        startFrom(block);
        setNow(time);
        setStartup(deployed ? 'ready' : 'no-contract');
      },
      () => setStartup('no-node'),
    );
  }, [attempt]);

  useEffect(() => {
    if (startup !== 'ready') return undefined;
    let offset = 0; // cât diferă ora lanțului de ora calculatorului
    const tick = () => setNow(Math.floor(Date.now() / 1000) + offset);
    const syncTime = async () => {
      offset = (await getChainTime()) - Math.floor(Date.now() / 1000);
      tick();
    };
    // Prețul e doar informativ: dacă e prea vechi (StalePrice), valoarea în dolari dispare.
    const loadPrice = () =>
      platform.weiToUsdCents(parseEther('1')).then(setCentsPerEth, () => setCentsPerEth(null));

    syncTime().catch(() => {});
    loadPrice();
    const unsubscribe = subscribe((message) => {
      setOnline(message.online);
      if (message.online) syncTime().catch(() => {});
    });
    const clock = setInterval(tick, TICK_MS);
    const price = setInterval(loadPrice, PRICE_REFRESH_MS);
    return () => {
      unsubscribe();
      clearInterval(clock);
      clearInterval(price);
    };
  }, [startup]);

  if (startup === 'ready') return <ChainContext value={{ online, now, centsPerEth }}>{children}</ChainContext>;

  const retry = ['Încearcă din nou', () => setAttempt(attempt + 1)];
  return (
    <main className="page page--message">
      {startup === 'checking' && <Message title="Se deschide casa de bilete…" />}
      {startup === 'no-node' && (
        <Message title={`Nodul ${NETWORK.name} nu răspunde`} role="alert" action={retry}>
          Aplicația citește evenimentele de la {RPC_URL}. Pornește nodul sau verifică internetul.
        </Message>
      )}
      {startup === 'no-contract' && (
        <Message title="Contractul lipsește de pe rețea" role="alert" action={retry}>
          Pe {NETWORK.name} nu există niciun contract la adresa {PLATFORM_ADDRESS}. Publică-l cu scriptul de deploy,
          apoi rulează „npm run sync-contracts”.
        </Message>
      )}
    </main>
  );
}

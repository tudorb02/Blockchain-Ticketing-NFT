import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { NETWORK } from '../chain/config';
import { formatEthShort, shortAddress } from '../format';
import { useChain } from '../state/ChainProvider';
import { useInterruptedTransaction } from '../state/useInterruptedTransaction';
import { useWallet } from '../state/WalletProvider';
import ConnectButton from './ConnectButton';

export default function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const previousPath = useRef(pathname);

  // La schimbarea paginii, cititoarele de ecran și tastatura continuă din noul conținut.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    window.scrollTo(0, 0);
    mainRef.current.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#continut">
        Sari la conținut
      </a>
      <header className="header">
        <Link className="header__brand" to="/">
          Cotor
        </Link>
        <nav className="header__nav" aria-label="Pagini">
          <NavLink to="/" end>
            Evenimente
          </NavLink>
          <NavLink to="/biletele-mele">Biletele mele</NavLink>
          <NavLink to="/organizator">Organizator</NavLink>
          <NavLink to="/intrare">Intrare</NavLink>
        </nav>
        <Account />
      </header>
      <Notices />
      <main id="continut" className="page" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer">
        <p>Biletele sunt NFT-uri pe {NETWORK.name}. Banii stau în contract până la finalul evenimentului.</p>
      </footer>
    </>
  );
}

function Account() {
  const { account, balance } = useWallet();
  if (!account) return <ConnectButton quiet />;
  return (
    <p className="header__account">
      <span className="visually-hidden">Cont conectat: </span>
      <span title={account}>{shortAddress(account)}</span>
      <strong>{balance === undefined ? '…' : formatEthShort(balance)}</strong>
    </p>
  );
}

function Notices() {
  const { online } = useChain();
  const { isWrongNetwork, fixNetwork, error } = useWallet();
  const isInterrupted = useInterruptedTransaction();
  return (
    <div className="notices" role="status">
      {!online && <p>Nodul {NETWORK.name} nu răspunde. Datele de pe ecran pot fi vechi; reîncerc automat.</p>}
      {isWrongNetwork && (
        <p>
          MetaMask e pe altă rețea.{' '}
          <button type="button" className="link" onClick={fixNetwork}>
            Treci pe {NETWORK.name}
          </button>
        </p>
      )}
      {isInterrupted && (
        <p>Tranzacția trimisă înainte de reîncărcarea paginii încă așteaptă confirmarea. Nu o trimite din nou.</p>
      )}
      {error && <p>{error}</p>}
    </div>
  );
}

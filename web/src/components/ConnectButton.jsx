import { useWallet } from '../state/WalletProvider';

export default function ConnectButton({ quiet = false }) {
  const { hasWallet, connect } = useWallet();
  const className = quiet ? 'button button--quiet' : 'button';
  if (!hasWallet) {
    return (
      <>
        <a className={className} href="https://metamask.io/download/" target="_blank" rel="noreferrer">
          Instalează MetaMask
        </a>
        {!quiet && (
          <p>
            MetaMask e un portofel digital gratuit, instalat în browser. Cu el plătești și păstrezi biletul. După
            instalare, reîncarcă pagina.
          </p>
        )}
      </>
    );
  }
  return (
    <button type="button" className={className} onClick={connect}>
      Conectează MetaMask
    </button>
  );
}

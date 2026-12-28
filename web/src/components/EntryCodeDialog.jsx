import { useEffect, useRef, useState } from 'react';
import { signEntryCode } from '../chain/checkin';
import { NETWORK } from '../chain/config';
import { describeError } from '../chain/errors';
import { useWallet } from '../state/WalletProvider';
import QrCode from './QrCode';

export default function EntryCodeDialog({ ticket, onClose }) {
  const { account, isWrongNetwork, fixNetwork } = useWallet();
  const dialogRef = useRef(null);
  const [entry, setEntry] = useState(null); // { code, expiresAt }
  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState(null);
  const secondsLeft = useSecondsLeft(entry?.expiresAt);
  const isExpired = entry !== null && secondsLeft === 0;

  useEffect(() => dialogRef.current.showModal(), []);

  async function sign() {
    setIsSigning(true);
    setError(null);
    try {
      setEntry(await signEntryCode(account, ticket.id));
    } catch (failure) {
      setError(describeError(failure));
    }
    setIsSigning(false);
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="entry-title" onClose={onClose}>
      <h1 id="entry-title">Codul de intrare</h1>
      <p className="dialog__note">
        {ticket.event.name}, biletul nr. {ticket.id.toString()}
      </p>

      {ticket.used ? (
        <p className="status status--confirmed" role="status">
          Intrarea a fost confirmată. Poți intra.
        </p>
      ) : entry && !isExpired ? (
        <EntryCode entry={entry} secondsLeft={secondsLeft} />
      ) : (
        <p className="dialog__note">
          MetaMask îți cere o semnătură care dovedește că biletul e al tău. Este gratuită și nu este o plată. Codul e
          valabil 2 minute, deci semnează când ajungi la intrare.
        </p>
      )}

      {!ticket.used && (isExpired || isSigning || error) && (
        <div className={`status status--${error ? 'failed' : 'signing'}`} role="status">
          {error ?? (isSigning ? 'Aștept semnătura ta în MetaMask.' : 'Codul a expirat. Semnează din nou pentru unul nou.')}
        </div>
      )}

      <div className="dialog__actions">
        <button type="button" className="button button--quiet" onClick={() => dialogRef.current.close()}>
          Închide
        </button>
        {isWrongNetwork ? (
          <button type="button" className="button" onClick={fixNetwork}>
            Treci pe {NETWORK.name}
          </button>
        ) : (
          !ticket.used &&
          (!entry || isExpired) && (
            <button type="button" className="button" onClick={sign} disabled={isSigning}>
              {isExpired ? 'Semnează un cod nou' : 'Semnează'}
            </button>
          )
        )}
      </div>
    </dialog>
  );
}

function EntryCode({ entry, secondsLeft }) {
  const [isCopied, setIsCopied] = useState(false);
  const time = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  return (
    <div className="entry-code">
      <QrCode text={entry.code} label="Cod QR pentru intrare" />
      <p className="entry-code__time" role="timer">
        Valabil încă <strong>{time}</strong>
      </p>
      <label className="visually-hidden" htmlFor="entry-code">
        Codul ca text
      </label>
      <textarea id="entry-code" readOnly rows="3" value={entry.code} onFocus={(event) => event.target.select()} />
      <button
        type="button"
        className="button button--quiet"
        onClick={() => navigator.clipboard.writeText(entry.code).then(() => setIsCopied(true), () => {})}
      >
        Copiază codul
      </button>
      <span role="status">{isCopied && 'Codul a fost copiat.'}</span>
    </div>
  );
}

function useSecondsLeft(expiresAt) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [expiresAt]);
  // "now" poate fi mai vechi decât codul abia semnat, deci plafonăm la durata lui.
  return expiresAt ? Math.min(120, Math.max(0, Math.ceil((expiresAt - now) / 1000))) : 0;
}

import { useCallback, useRef, useState } from 'react';
import { decodeEntryCode, verifyEntryCode } from '../chain/checkin';
import { CHECK_IN_RESULTS } from '../chain/checkinResults';
import { getEvent, getTicket } from '../chain/contracts';
import { describeError } from '../chain/errors';
import ConnectPrompt from '../components/ConnectPrompt';
import Field from '../components/Field';
import QrScanner, { canScan } from '../components/QrScanner';
import { useTransaction } from '../components/TransactionDialog';
import { shortAddress } from '../format';
import { useWallet } from '../state/WalletProvider';
import { useChainData } from '../state/useChainData';

const VALID = 0;
const TICKET_NOT_FOUND = 1;

export default function CheckInPage() {
  const { account } = useWallet();
  return (
    <>
      <title>Intrare · Cotor</title>
      <h1 className="page-title">Intrare</h1>
      {account ? (
        <CheckIn key={account} account={account} />
      ) : (
        <ConnectPrompt>Doar organizatorul evenimentului poate confirma intrarea.</ConnectPrompt>
      )}
    </>
  );
}

function CheckIn({ account }) {
  const [text, setText] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState(null);
  const [entry, setEntry] = useState(null);
  const checks = useRef(0);

  const verify = useCallback((code) => {
    const decoded = decodeEntryCode(code);
    // Fiecare verificare are numărul ei: același cod, prezentat a doua oară, este verificat de la zero.
    checks.current += 1;
    setEntry(decoded && { ...decoded, check: checks.current });
    setError(decoded ? null : 'Acesta nu este un cod de intrare. Codul începe cu „bilet:”.');
  }, []);

  const handleScan = useCallback(
    (code) => {
      setIsScanning(false);
      setText(code);
      verify(code);
    },
    [verify],
  );

  const reset = () => {
    setText('');
    setEntry(null);
    setError(null);
  };

  return (
    <div className="check-in">
      <form
        className="check-in__form"
        noValidate
        onSubmit={(submit) => {
          submit.preventDefault();
          verify(text);
        }}
      >
        {isScanning ? (
          <QrScanner onCode={handleScan} onClose={() => setIsScanning(false)} />
        ) : (
          canScan() && (
            <button
              type="button"
              className="button"
              onClick={() => {
                reset(); // cât se caută următorul cod, rezultatul vechi nu rămâne pe ecran
                setIsScanning(true);
              }}
            >
              Scanează cu camera
            </button>
          )
        )}
        <Field
          name="code"
          label="Codul de pe telefonul spectatorului"
          hint={canScan() ? 'Scanează codul QR sau lipește textul de sub el.' : 'Lipește textul de sub codul QR.'}
          as="textarea"
          rows="4"
          spellCheck="false"
          autoComplete="off"
          value={text}
          onChange={(change) => {
            setText(change.target.value);
            setEntry(null); // rezultatul vechi nu trebuie confundat cu cel al codului nou
          }}
          error={error}
        />
        <button type="submit" className={canScan() ? 'button button--quiet' : 'button'}>
          Verifică biletul
        </button>
      </form>
      <div aria-live="assertive">
        {entry && <Verdict key={entry.check} entry={entry} account={account} onNext={reset} />}
      </div>
    </div>
  );
}

async function inspectEntry(entry) {
  const status = await verifyEntryCode(entry);
  if (status === TICKET_NOT_FOUND) return { status };
  const ticket = await getTicket(entry.tokenId);
  return { status, ticket, event: await getEvent(ticket.eventId) };
}

/**
 * Verificarea e doar o previzualizare: până la confirmare, biletul poate fi revândut.
 * "Poate intra" apare numai după ce contractul a înregistrat intrarea.
 */
function Verdict({ entry, account, onNext }) {
  const openTransaction = useTransaction();
  const [isConfirmed, setIsConfirmed] = useState(false);
  const { data, error } = useChainData(
    () => inspectEntry(entry),
    entry.signature,
    (log) => log.args.tokenId === entry.tokenId || log.name === 'EventCancelled',
  );

  if (error) return <p role="alert">{describeError(error)}</p>;
  if (!data) return <p>Se verifică…</p>;

  const { status, ticket, event } = data;
  const isValid = status === VALID;
  const isMyEvent = event?.organizer === account;
  const { title, advice } = CHECK_IN_RESULTS[status];

  const confirm = () =>
    openTransaction({
      title: 'Confirmi intrarea',
      note: 'Biletul devine folosit și nu mai poate fi vândut sau prezentat a doua oară.',
      done: 'Intrarea e înregistrată.',
      steps: [
        {
          label: `Biletul nr. ${entry.tokenId}, ${event.name}`,
          method: 'checkIn',
          args: [entry.tokenId, entry.deadline, entry.signature],
        },
      ],
      onDone: () => setIsConfirmed(true),
    });

  const tone = isConfirmed ? 'verdict--confirmed' : isValid ? 'verdict--valid' : '';
  return (
    <section className={`verdict ${tone}`}>
      <h2>{isConfirmed ? 'Poate intra' : title}</h2>
      {event && (
        <p>
          <strong>{event.name}</strong>
          <br />
          Biletul nr. {ticket.id.toString()}, contul {shortAddress(ticket.holder)}
        </p>
      )}
      {isConfirmed && <p>Intrarea e înregistrată, iar biletul nu mai poate fi folosit.</p>}
      {!isConfirmed && (
        <p>
          {isValid && !isMyEvent
            ? 'Evenimentul e al altui organizator. Conectează contul cu care a fost publicat ca să confirmi intrarea.'
            : advice}
        </p>
      )}
      <div className="verdict__actions">
        {isValid && isMyEvent && !isConfirmed && (
          <button type="button" className="button" onClick={confirm}>
            Confirmă intrarea
          </button>
        )}
        <button type="button" className="button button--quiet" onClick={onNext}>
          Următorul bilet
        </button>
      </div>
    </section>
  );
}

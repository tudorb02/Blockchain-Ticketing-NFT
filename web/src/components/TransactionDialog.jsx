import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { NETWORK } from '../chain/config';
import { describeError, NOT_ENOUGH_ETH } from '../chain/errors';
import { estimateCost, sendTransaction } from '../chain/transactions';
import { forgetTransaction, rememberTransaction } from '../state/useInterruptedTransaction';
import { formatEth, formatEthShort, formatUsd, shortAddress } from '../format';
import { useChain } from '../state/ChainProvider';
import { useWallet } from '../state/WalletProvider';

const TransactionContext = createContext(null);

/**
 * Întoarce funcția care deschide dialogul unei tranzacții:
 *   { title, note, done, steps: [{ label, method, args, value }], onDone }
 * Toate tranzacțiile din aplicație trec pe aici, deci arată la fel și au aceleași protecții.
 */
export const useTransaction = () => useContext(TransactionContext);

/** Dacă elementul cu focus a dispărut, tastatura continuă din conținutul paginii, nu de la început. */
function keepFocusInPage() {
  if (document.activeElement === document.body) document.getElementById('continut')?.focus({ preventScroll: true });
}

export function TransactionProvider({ children }) {
  const { account } = useWallet();
  const [request, setRequest] = useState(null);
  // id nou la fiecare deschidere, deci un dialog deschis imediat după altul pornește de la zero.
  const open = useCallback(
    (details) => setRequest((previous) => ({ ...details, account, id: (previous?.id ?? 0) + 1 })),
    [account],
  );
  const close = () => {
    setRequest(null);
    // Browserul redă focusul butonului de la care am pornit. Datele noi îl pot scoate din pagină înainte
    // de închidere sau imediat după, așa că verificăm de două ori.
    keepFocusInPage();
    setTimeout(keepFocusInPage, 1500);
  };
  return (
    <TransactionContext value={open}>
      {children}
      {request && <TransactionDialog key={request.id} request={request} onClose={close} />}
    </TransactionContext>
  );
}

const STATUS_TEXT = {
  estimating: 'Se calculează comisionul…',
  ready: 'Nimic nu se plătește până nu semnezi.',
  signing: 'Aștept semnătura ta în MetaMask.',
  sent: 'Trimisă. Aștept să fie inclusă într-un bloc.',
  slow: 'Încă nu e confirmată. Rețeaua e aglomerată; o poți accelera din MetaMask.',
};

function TransactionDialog({ request, onClose }) {
  const { title, note, done, steps, onDone } = request;
  const { account, isWrongNetwork, fixNetwork } = useWallet();
  const { pathname } = useLocation();
  const [openedOn] = useState(pathname);
  const dialogRef = useRef(null);
  const statusRef = useRef(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [cost, setCost] = useState(null);
  const [progress, setProgress] = useState({ status: 'estimating' });
  const [attempt, setAttempt] = useState(0);

  const step = steps[stepIndex];
  const { status, hash, error } = progress;
  const isBusy = status === 'signing' || status === 'sent';
  const isFinished = status === 'confirmed';
  const accountChanged = account !== request.account;

  useEffect(() => dialogRef.current.showModal(), []);

  // Butonul Înapoi al browserului: închidem dialogul, dar nu pierdem din ochi o tranzacție trimisă.
  const handleNavigation = useEffectEvent(() => {
    if (!isBusy) dialogRef.current.close();
  });
  useEffect(() => {
    if (pathname !== openedOn) handleNavigation();
  }, [pathname, openedOn]);

  // Butonul apăsat dispare când se schimbă starea, deci mutăm focusul pe mesajul care îi ia locul.
  useEffect(() => {
    if (document.activeElement !== document.body && document.activeElement !== dialogRef.current) return;
    statusRef.current.tabIndex = -1;
    statusRef.current.focus();
  }, [status]);

  useEffect(() => {
    let active = true;
    estimateCost(step, request.account).then(
      (result) => {
        if (!active) return;
        setCost(result);
        setProgress(result.canAfford ? { status: 'ready' } : { status: 'failed', error: NOT_ENOUGH_ETH });
      },
      (failure) => active && setProgress({ status: 'failed', error: describeError(failure) }),
    );
    return () => {
      active = false;
    };
  }, [step, request.account, attempt]);

  const estimateAgain = () => {
    setCost(null);
    setProgress({ status: 'estimating' });
    setAttempt(attempt + 1);
  };

  async function confirm() {
    // Butonul dispare imediat, deci aceeași tranzacție nu poate fi trimisă de două ori.
    setProgress({ status: 'signing' });
    let sentHash;
    try {
      const confirmedHash = await sendTransaction(step, {
        from: request.account,
        gasLimit: cost.gasLimit,
        onStatus: (next) => {
          sentHash = next.hash;
          if (sentHash) rememberTransaction(sentHash);
          setProgress(next);
        },
      });
      if (stepIndex + 1 < steps.length) {
        setCost(null);
        setStepIndex(stepIndex + 1);
        setProgress({ status: 'estimating' });
      } else {
        setProgress({ status: 'confirmed', hash: confirmedHash });
        onDone?.();
      }
    } catch (failure) {
      setProgress({ status: 'failed', error: describeError(failure), hash: sentHash });
    } finally {
      forgetTransaction();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="transaction-title"
      closedby={isBusy ? 'none' : 'closerequest'}
      onCancel={(event) => isBusy && event.preventDefault()}
      onClose={onClose}
    >
      {steps.length > 1 && !isFinished && (
        <p className="dialog__step">
          Pasul {stepIndex + 1} din {steps.length}
        </p>
      )}
      <h1 id="transaction-title">{title}</h1>
      {note && !isFinished && <p className="dialog__note">{note}</p>}

      {!isFinished && <Receipt step={step} cost={cost} account={request.account} />}

      <div ref={statusRef} className={`status status--${status}`} role="status">
        <StatusText status={status} error={error} done={done} />
        {hash && <TransactionHash hash={hash} />}
      </div>

      {accountChanged && !isFinished && !isBusy && (
        <p className="status status--failed" role="alert">
          Ai schimbat contul între timp. Închide și ia-o de la capăt cu noul cont.
        </p>
      )}

      <div className="dialog__actions">
        {!isBusy && (
          <button type="button" className="button button--quiet" onClick={() => dialogRef.current.close()}>
            {isFinished ? 'Gata' : 'Închide'}
          </button>
        )}
        {isWrongNetwork && !isBusy && !isFinished && (
          <button type="button" className="button" onClick={fixNetwork}>
            Treci pe {NETWORK.name}
          </button>
        )}
        {!isWrongNetwork && !accountChanged && status === 'ready' && (
          <button type="button" className="button" onClick={confirm}>
            Semnează în MetaMask
          </button>
        )}
        {!isWrongNetwork && !accountChanged && status === 'failed' && (
          <button type="button" className="button" onClick={estimateAgain}>
            Încearcă din nou
          </button>
        )}
      </div>
    </dialog>
  );
}

function StatusText({ status, error, done }) {
  if (status === 'failed') {
    return (
      <p>
        <strong>Nu a mers.</strong> {error}
      </p>
    );
  }
  if (status === 'confirmed') {
    return (
      <p>
        <strong>Confirmată.</strong> {done}
      </p>
    );
  }
  return <p>{STATUS_TEXT[status]}</p>;
}

function Receipt({ step, cost, account }) {
  const { centsPerEth } = useChain();
  const value = step.value ?? 0n;
  const usd = (wei) => centsPerEth !== null && <small> ({formatUsd(wei, centsPerEth)})</small>;
  const number = (gas) => gas.toLocaleString('ro-RO');
  return (
    <dl className="receipt">
      <div>
        <dt>Acțiune</dt>
        <dd>{step.label}</dd>
      </div>
      <div>
        <dt>Cont</dt>
        <dd>{shortAddress(account)}</dd>
      </div>
      {value > 0n && (
        <div>
          <dt>Preț</dt>
          <dd>
            {formatEth(value)}
            {usd(value)}
          </dd>
        </div>
      )}
      <div>
        <dt>Comision de rețea, estimat</dt>
        <dd>{cost ? <>{formatEthShort(cost.fee)}{usd(cost.fee)}</> : '…'}</dd>
      </div>
      <div>
        <dt>Limită de gas (estimare + 20%)</dt>
        <dd>{cost ? `${number(cost.gas)} → ${number(cost.gasLimit)}` : '…'}</dd>
      </div>
      <div className="receipt__total">
        <dt>Total estimat</dt>
        <dd>{cost ? <>{formatEthShort(value + cost.fee)}{usd(value + cost.fee)}</> : '…'}</dd>
      </div>
    </dl>
  );
}

function TransactionHash({ hash }) {
  if (!NETWORK.explorerUrl) return <p className="status__hash">Tranzacția {shortAddress(hash)}</p>;
  return (
    <p className="status__hash">
      <a href={`${NETWORK.explorerUrl}/tx/${hash}`} target="_blank" rel="noreferrer">
        Vezi tranzacția pe Etherscan
      </a>
    </p>
  );
}

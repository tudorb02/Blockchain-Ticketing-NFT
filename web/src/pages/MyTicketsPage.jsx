import { useState } from 'react';
import { Link } from 'react-router';
import { getTicketsOf } from '../chain/contracts';
import { describeError } from '../chain/errors';
import ConnectPrompt from '../components/ConnectPrompt';
import EntryCodeDialog from '../components/EntryCodeDialog';
import Field from '../components/Field';
import Message from '../components/Message';
import PendingMoney from '../components/PendingMoney';
import Ticket from '../components/Ticket';
import { useTransaction } from '../components/TransactionDialog';
import { getMaxResalePrice, isCheckInOpen } from '../eventStatus';
import { formatEth, parseEth } from '../format';
import { useChain } from '../state/ChainProvider';
import { useWallet } from '../state/WalletProvider';
import { useChainData } from '../state/useChainData';
import { usePendingMoney, WITHDRAW_STEP } from '../state/usePendingMoney';

export default function MyTicketsPage() {
  const { account } = useWallet();
  return (
    <>
      <title>Biletele mele · Cotor</title>
      <h1 className="page-title">Biletele mele</h1>
      {account ? (
        <Tickets key={account} account={account} />
      ) : (
        <ConnectPrompt>Biletele sunt legate de contul din MetaMask. Conectează-l ca să le vezi.</ConnectPrompt>
      )}
    </>
  );
}

function Tickets({ account }) {
  const pending = usePendingMoney(account);
  // Un bilet se poate schimba din multe motive (intrare, anulare, vânzare), deci recitim la orice eveniment.
  const { data: tickets, error } = useChainData(
    () => getTicketsOf(account),
    `tickets-${account}`,
    (log) => log.args.eventId !== undefined,
  );

  return (
    <>
      <PendingMoney amount={pending} />
      {error && <Message title="Biletele nu pot fi citite" role="alert">{describeError(error)}</Message>}
      {!tickets && !error && <Message title="Se caută biletele…" role="status" />}
      {tickets?.length === 0 && (
        <Message title="Niciun bilet în acest cont">
          <Link to="/">Vezi evenimentele</Link> și cumpără primul bilet.
        </Message>
      )}
      <ul className="tickets">
        {tickets?.map((ticket) => (
          <li key={ticket.id}>
            <Ticket
              event={ticket.event}
              isTorn={ticket.used}
              isVoid={ticket.event.cancelled}
              stub={<Stub ticket={ticket} pending={pending} />}
            >
              <p className="ticket__number">Biletul nr. {ticket.id.toString()}</p>
            </Ticket>
          </li>
        ))}
      </ul>
    </>
  );
}

function Stub({ ticket, pending }) {
  // Dialogul e aici, nu în ActiveStub, ca să rămână deschis și când biletul devine folosit.
  const [isCodeOpen, setIsCodeOpen] = useState(false);
  return (
    <>
      <StubContent ticket={ticket} pending={pending} onShowCode={() => setIsCodeOpen(true)} />
      {isCodeOpen && <EntryCodeDialog ticket={ticket} onClose={() => setIsCodeOpen(false)} />}
    </>
  );
}

function StubContent({ ticket, pending, onShowCode }) {
  const { now } = useChain();
  if (ticket.event.cancelled) return <RefundStub ticket={ticket} pending={pending} />;
  if (ticket.used) return <State title="Folosit">S-a intrat cu acest bilet.</State>;
  if (now >= ticket.event.endsAt) return <State title="Expirat">Evenimentul s-a încheiat.</State>;
  return <ActiveStub ticket={ticket} onShowCode={onShowCode} />;
}

function State({ title, children }) {
  return (
    <div>
      <p className="ticket__state">{title}</p>
      <p>{children}</p>
    </div>
  );
}

function RefundStub({ ticket, pending }) {
  const openTransaction = useTransaction();
  const price = formatEth(ticket.event.price);

  if (ticket.refunded && !pending) return <State title="Rambursat">Ai primit înapoi {price}.</State>;

  // Dacă utilizatorul s-a oprit după primul pas, îl reia de la al doilea.
  if (ticket.refunded) {
    return (
      <>
        <State title="Aproape gata">Pasul 2 din 2: retrage banii în contul tău.</State>
        <button
          type="button"
          className="button"
          onClick={() =>
            openTransaction({
              title: 'Pasul 2 din 2: retrage banii',
              done: `Ai primit ${formatEth(pending)}.`,
              steps: [WITHDRAW_STEP],
            })
          }
        >
          Retrage banii
        </button>
      </>
    );
  }

  return (
    <>
      <State title="Anulat">Primești înapoi prețul inițial, {price}.</State>
      <button
        type="button"
        className="button"
        onClick={() =>
          openTransaction({
            title: 'Îți iei banii înapoi',
            note: 'Sunt două semnături: întâi înregistrezi cererea, apoi retragi banii. Te poți opri între ele.',
            done: 'Banii sunt în contul tău.',
            steps: [{ label: `Ceri rambursarea de ${price}`, method: 'claimRefund', args: [ticket.id] }, WITHDRAW_STEP],
          })
        }
      >
        Cere banii înapoi
      </button>
    </>
  );
}

function ActiveStub({ ticket, onShowCode }) {
  const { now } = useChain();
  const openTransaction = useTransaction();
  const [isSelling, setIsSelling] = useState(false);
  const isListed = ticket.listingPrice > 0n;

  if (isSelling) return <SellForm ticket={ticket} onClose={() => setIsSelling(false)} />;

  return (
    <>
      {isListed ? (
        <State title="La vânzare">Preț cerut: {formatEth(ticket.listingPrice)}</State>
      ) : (
        <State title="Valabil">
          {isCheckInOpen(ticket.event, now)
            ? 'Intrarea e deschisă.'
            : 'Codul de intrare apare cu 2 ore înainte de eveniment.'}
        </State>
      )}
      {isCheckInOpen(ticket.event, now) && (
        <button type="button" className="button" onClick={onShowCode}>
          Arată codul de intrare
        </button>
      )}
      <button type="button" className="button button--quiet" onClick={() => setIsSelling(true)}>
        {isListed ? 'Schimbă prețul' : 'Vinde biletul'}
      </button>
      {isListed && (
        <button
          type="button"
          className="button button--quiet"
          onClick={() =>
            openTransaction({
              title: 'Retragi biletul de la vânzare',
              done: 'Biletul nu mai este la vânzare.',
              steps: [
                {
                  label: `Biletul nr. ${ticket.id} nu mai e de vânzare`,
                  method: 'cancelListing',
                  args: [ticket.id],
                },
              ],
            })
          }
        >
          Nu-l mai vinde
        </button>
      )}
    </>
  );
}

function SellForm({ ticket, onClose }) {
  const openTransaction = useTransaction();
  const [error, setError] = useState(null);
  const maxPrice = getMaxResalePrice(ticket.event);

  function handleSubmit(submit) {
    submit.preventDefault();
    const input = submit.target.elements[`price-${ticket.id}`];
    const price = parseEth(input.value);
    if (!price || price > maxPrice) {
      setError(`Scrie o sumă între 0 și ${formatEth(maxPrice)}, de exemplu ${formatEth(ticket.event.price)}.`);
      input.focus();
      return;
    }
    setError(null);
    openTransaction({
      title: 'Pui biletul la vânzare',
      note: 'Biletul rămâne la tine până îl cumpără cineva. Atunci banii apar la „Bani de retras”.',
      done: `Biletul e la vânzare cu ${formatEth(price)}.`,
      steps: [{ label: `Ceri ${formatEth(price)}`, method: 'listTicket', args: [ticket.id, price] }],
      onDone: onClose,
    });
  }

  return (
    <form className="sell" onSubmit={handleSubmit} noValidate>
      <Field
        name={`price-${ticket.id}`}
        label="Preț în ETH"
        hint={`Cel mult ${formatEth(maxPrice)}`}
        error={error}
        inputMode="decimal"
        autoComplete="off"
        autoFocus
      />
      <button type="submit" className="button">
        Pune la vânzare
      </button>
      <button type="button" className="button button--quiet" onClick={onClose}>
        Renunță
      </button>
    </form>
  );
}

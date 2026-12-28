import { Link, useParams } from 'react-router';
import { getEvent, getResaleTickets, platform } from '../chain/contracts';
import { describeError } from '../chain/errors';
import ConnectButton from '../components/ConnectButton';
import Message from '../components/Message';
import Poster from '../components/Poster';
import { useTransaction } from '../components/TransactionDialog';
import { getEventStatus, getMaxResalePrice } from '../eventStatus';
import { countOf, formatDate, formatEth, formatNumber, formatTime, formatUsd, shortAddress } from '../format';
import { useChain } from '../state/ChainProvider';
import { useWallet } from '../state/WalletProvider';
import { useChainData } from '../state/useChainData';
import { useMetadata } from '../state/useMetadata';

export default function EventPage() {
  const { id } = useParams();
  const eventId = /^[1-9]\d{0,14}$/.test(id) ? Number(id) : 0; // id-ul 0 nu există, deci contractul răspunde EventNotFound
  const { data: event, error } = useChainData(
    () => getEvent(eventId),
    `event-${eventId}`,
    (log) => Number(log.args.eventId) === eventId,
  );
  if (error) {
    return (
      <Message title="Evenimentul nu poate fi afișat" role="alert">
        {describeError(error)} <Link to="/">Vezi evenimentele</Link>
      </Message>
    );
  }
  if (!event) return <Message title="Se încarcă evenimentul…" role="status" />;
  return <EventDetails event={event} />;
}

const isOver = (event, now) => event.cancelled || now >= event.endsAt;

function EventDetails({ event }) {
  const { now } = useChain();
  const metadata = useMetadata(event.metadataURI);
  return (
    <>
      <title>{`${event.name} · Cotor`}</title>
      <div className="event">
        <div className="event__poster">
          <Poster event={event} metadata={metadata} eager />
        </div>
        <div className="event__info">
          {isOver(event, now) && <p className="event__status">{getEventStatus(event, now).text}</p>}
          <h1>{event.name}</h1>
          <p className="event__when">
            {formatDate(event.startsAt)}, {formatTime(event.startsAt)}–{formatTime(event.endsAt)}
          </p>
          {metadata?.location && <p className="event__where">{metadata.location}</p>}
          {metadata?.description && <p className="event__description">{metadata.description}</p>}
          <p className="event__organizer">
            Organizator <span title={event.organizer}>{shortAddress(event.organizer)}</span>
          </p>
        </div>
        <BuyPanel event={event} />
      </div>
      <Resale event={event} />
    </>
  );
}

function BuyPanel({ event }) {
  const { now, centsPerEth } = useChain();
  const status = getEventStatus(event, now);
  const seats = event.capacity - event.sold;
  return (
    <section className="buy ticket" aria-labelledby="buy-title">
      <div className="ticket__main">
        <h2 id="buy-title">Un bilet</h2>
        <dl className="rules">
          {!isOver(event, now) && (
            <div>
              <dt>Locuri</dt>
              <dd>
                {seats === 1 ? '1 liber' : `${formatNumber(seats)} libere`} din {formatNumber(event.capacity)}
              </dd>
            </div>
          )}
          <div>
            <dt>Limită</dt>
            <dd>{countOf(event.maxPerWallet, 'bilet', 'bilete')} pentru un cont</dd>
          </div>
          <div>
            <dt>Revânzare</dt>
            <dd>cel mult {formatEth(getMaxResalePrice(event))}</dd>
          </div>
          <div>
            <dt>Rambursare</dt>
            <dd>prețul inițial, dacă evenimentul se anulează</dd>
          </div>
        </dl>
      </div>
      <div className="ticket__stub">
        <p className="price">
          {formatEth(event.price)}
          {centsPerEth !== null && <small>{formatUsd(event.price, centsPerEth)}</small>}
        </p>
        {status.key === 'on-sale' ? <BuyButton event={event} /> : <SalesClosed status={status} />}
      </div>
    </section>
  );
}

const MY_TICKETS = <Link to="/biletele-mele">Biletele mele</Link>;
const BOUGHT = <>Biletul e al tău. Îl găsești în {MY_TICKETS}.</>;

const CLOSED_REASON = {
  cancelled: <>Evenimentul a fost anulat. Dacă ai bilet, cere banii înapoi din {MY_TICKETS}.</>,
  ended: 'Evenimentul s-a încheiat.',
  started: 'Vânzarea s-a închis la începerea evenimentului.',
  'sold-out': 'Mai jos vezi dacă cineva își revinde biletul.',
};

function SalesClosed({ status }) {
  return (
    <p>
      <strong>{status.text}.</strong> {CLOSED_REASON[status.key]}
    </p>
  );
}

function BuyButton({ event }) {
  const { account } = useWallet();
  const openTransaction = useTransaction();
  const { data: bought } = useChainData(
    async () => (account ? Number(await platform.purchasedBy(event.id, account)) : 0),
    `bought-${event.id}-${account}`,
    (log) => log.name === 'TicketSold' && log.args.buyer === account,
  );

  if (!account) return <ConnectButton />;
  if (bought >= event.maxPerWallet) {
    return <p>Ai cumpărat deja {countOf(bought, 'bilet', 'bilete')}, limita pentru un cont.</p>;
  }
  return (
    <button
      type="button"
      className="button"
      onClick={() =>
        openTransaction({
          title: `Bilet la ${event.name}`,
          done: BOUGHT,
          steps: [{ label: 'Cumperi un bilet', method: 'buyTicket', args: [event.id], value: event.price }],
        })
      }
    >
      Cumpără biletul
    </button>
  );
}

const RESALE_LOGS = ['TicketListed', 'ListingCancelled', 'TicketResold', 'CheckedIn'];

function Resale({ event }) {
  const { now } = useChain();
  const { data: tickets, error } = useChainData(
    () => getResaleTickets(event.id),
    `resale-${event.id}`,
    (log) => RESALE_LOGS.includes(log.name) && Number(log.args.eventId) === event.id,
  );
  // După anulare, contractul poate păstra prețuri vechi: nu mai arătăm nimic de vânzare.
  if (isOver(event, now)) return null;

  return (
    <section className="resale" aria-labelledby="resale-title">
      <h2 id="resale-title">Bilete la revânzare</h2>
      {error && <p role="alert">{describeError(error)}</p>}
      {!tickets && !error && <p role="status">Se încarcă…</p>}
      {tickets?.length === 0 && <p>Nimeni nu vinde acum un bilet la acest eveniment.</p>}
      {tickets?.length > 0 && (
        <>
          <p className="resale__warning">
            Dacă evenimentul se anulează, primești înapoi doar prețul inițial, {formatEth(event.price)}, chiar dacă ai
            plătit mai mult.
          </p>
          <ul>
            {tickets.map((ticket) => (
              <ResaleRow key={ticket.id} event={event} ticket={ticket} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ResaleRow({ event, ticket }) {
  const { account } = useWallet();
  const openTransaction = useTransaction();
  return (
    <li className="resale-row">
      <p>
        <strong>Biletul nr. {ticket.id.toString()}</strong>
        <br />
        de la {shortAddress(ticket.holder)}
      </p>
      <p className="price">{formatEth(ticket.listingPrice)}</p>
      {!account && <ConnectButton quiet />}
      {account === ticket.holder && <p>Biletul tău</p>}
      {account && account !== ticket.holder && (
        <button
          type="button"
          className="button button--quiet"
          onClick={() =>
            openTransaction({
              title: `Biletul nr. ${ticket.id} la ${event.name}`,
              note: `Dacă evenimentul se anulează, primești înapoi prețul inițial: ${formatEth(event.price)}.`,
              done: BOUGHT,
              steps: [
                {
                  label: 'Cumperi de la alt spectator',
                  method: 'buyResale',
                  args: [ticket.id],
                  value: ticket.listingPrice,
                },
              ],
            })
          }
        >
          Cumpără<span className="visually-hidden"> biletul nr. {ticket.id.toString()}</span>
        </button>
      )}
    </li>
  );
}

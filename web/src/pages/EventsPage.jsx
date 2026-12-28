import { useState } from 'react';
import { Link } from 'react-router';
import { getEvents } from '../chain/contracts';
import { describeError } from '../chain/errors';
import Message from '../components/Message';
import Poster from '../components/Poster';
import Ticket from '../components/Ticket';
import { getEventStatus } from '../eventStatus';
import { countOf, formatDay, formatEth, formatMonth, formatNumber, formatTime, formatUsd, formatWeekday } from '../format';
import { useChain } from '../state/ChainProvider';
import { useChainData } from '../state/useChainData';
import { useMetadata } from '../state/useMetadata';

const PAGE_SIZE = 20;
const EVENT_LOGS = ['EventCreated', 'TicketSold', 'EventCancelled'];

const loadEvents = (previous, logs) =>
  getEvents(previous, new Set((logs ?? []).map((log) => Number(log.args.eventId))));

// "Seara" găsește și "Seară": căutarea ignoră diacriticele.
const simplify = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function EventsPage() {
  const { now } = useChain();
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const { data: events, error } = useChainData(loadEvents, 'events', (log) => EVENT_LOGS.includes(log.name));

  if (error) return <Message title="Evenimentele nu pot fi citite" role="alert">{describeError(error)}</Message>;
  if (!events) return <Message title="Se încarcă programul…" role="status" />;

  const upcoming = events.filter((event) => event.endsAt > now).sort((a, b) => a.startsAt - b.startsAt);
  const featured = upcoming.find((event) => getEventStatus(event, now).key === 'on-sale');
  const others = upcoming.filter((event) => event !== featured);
  const search = simplify(query.trim());
  const found = search ? upcoming.filter((event) => simplify(event.name).includes(search)) : others;

  return (
    <>
      <title>Evenimente · Cotor</title>
      <h1 className="visually-hidden">Evenimente</h1>
      {upcoming.length === 0 && (
        <Message title="Niciun eveniment în program">Când un organizator publică unul, apare aici imediat.</Message>
      )}
      {featured && <Ticket event={featured} isLarge stub={<FeaturedStub event={featured} />} />}

      {others.length > 0 && (
        <section className="programme" aria-labelledby="programme-title">
          <div className="programme__head">
            <h2 id="programme-title">Program</h2>
            {others.length > 5 && (
              <label className="search">
                Caută un eveniment
                <input
                  type="search"
                  value={query}
                  onChange={(change) => {
                    setQuery(change.target.value);
                    setVisible(PAGE_SIZE);
                  }}
                />
              </label>
            )}
          </div>
          {found.length === 0 && <p role="status">Niciun eveniment nu se potrivește cu „{query}”.</p>}
          <ul>
            {found.slice(0, visible).map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
          {found.length > visible && (
            <button type="button" className="button button--quiet" onClick={() => setVisible(visible + PAGE_SIZE)}>
              Arată încă {Math.min(PAGE_SIZE, found.length - visible)}
            </button>
          )}
        </section>
      )}
    </>
  );
}

const seatsLeft = (event) =>
  `${countOf(event.capacity - event.sold, 'loc liber', 'locuri libere')} din ${formatNumber(event.capacity)}`;

function FeaturedStub({ event }) {
  const { centsPerEth } = useChain();
  return (
    <>
      <p className="price">
        {formatEth(event.price)}
        {centsPerEth !== null && <small>{formatUsd(event.price, centsPerEth)}</small>}
      </p>
      <p>{seatsLeft(event)}</p>
      <Link className="button" to={`/eveniment/${event.id}`}>
        Cumpără bilet
      </Link>
    </>
  );
}

function EventRow({ event }) {
  const { now } = useChain();
  const metadata = useMetadata(event.metadataURI);
  const status = getEventStatus(event, now);
  return (
    <li className="event-row">
      <p className="event-row__date">
        <span className="event-row__day">{formatDay(event.startsAt)}</span>
        <span>
          <span className="event-row__month">{formatMonth(event.startsAt)}</span>
          {formatWeekday(event.startsAt)}, {formatTime(event.startsAt)}
        </span>
      </p>
      <Poster event={event} metadata={metadata} />
      <div className="event-row__text">
        <h3>
          <Link to={`/eveniment/${event.id}`}>{event.name}</Link>
        </h3>
        {metadata?.location && <p>{metadata.location}</p>}
      </div>
      <p className="event-row__offer">
        <strong>{formatEth(event.price)}</strong>
        <span>{status.key === 'on-sale' ? seatsLeft(event) : status.text}</span>
      </p>
    </li>
  );
}

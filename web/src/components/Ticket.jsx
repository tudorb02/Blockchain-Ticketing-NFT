import { Link } from 'react-router';
import { useMetadata } from '../state/useMetadata';
import { formatDate, formatTime } from '../format';
import Poster from './Poster';

/**
 * Biletul: corpul (afiș, eveniment, dată) și cotorul (stub), despărțite de linia de rupere.
 * isTorn = biletul a fost folosit, deci cotorul e rupt.
 */
export default function Ticket({ event, stub, children, isTorn = false, isVoid = false, isLarge = false }) {
  const metadata = useMetadata(event.metadataURI);
  const className = [
    'ticket',
    isTorn && 'ticket--torn',
    isVoid && 'ticket--void',
    isLarge && 'ticket--large',
  ].filter(Boolean).join(' ');
  return (
    <article className={className}>
      <div className="ticket__main">
        <Poster event={event} metadata={metadata} eager={isLarge} />
        <div className="ticket__body">
          <h2 className="ticket__name">
            <Link to={`/eveniment/${event.id}`}>{event.name}</Link>
          </h2>
          <p className="ticket__when">
            {formatDate(event.startsAt)}, ora {formatTime(event.startsAt)}
          </p>
          {metadata?.location && <p className="ticket__where">{metadata.location}</p>}
          {children}
        </div>
      </div>
      <div className="ticket__stub">{stub}</div>
    </article>
  );
}

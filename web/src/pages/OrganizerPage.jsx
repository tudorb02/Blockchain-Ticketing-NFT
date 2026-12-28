import { Link } from 'react-router';
import { getEvents, platform } from '../chain/contracts';
import { describeError } from '../chain/errors';
import ApproveOrganizer from '../components/ApproveOrganizer';
import ConnectPrompt from '../components/ConnectPrompt';
import CreateEventForm from '../components/CreateEventForm';
import PendingMoney from '../components/PendingMoney';
import { useTransaction } from '../components/TransactionDialog';
import { getEventStatus, isCheckInOpen } from '../eventStatus';
import { formatDate, formatEth, formatNumber, formatTime } from '../format';
import { useChain } from '../state/ChainProvider';
import { useWallet } from '../state/WalletProvider';
import { useChainData } from '../state/useChainData';
import { usePendingMoney } from '../state/usePendingMoney';

export default function OrganizerPage() {
  const { account } = useWallet();
  return (
    <>
      <title>Organizator · Cotor</title>
      <h1 className="page-title">Organizator</h1>
      {account ? (
        <Dashboard key={account} account={account} />
      ) : (
        <ConnectPrompt>Conectează contul cu care publici evenimente.</ConnectPrompt>
      )}
    </>
  );
}

function Dashboard({ account }) {
  const pending = usePendingMoney(account);
  const { data: roles, error } = useChainData(
    async () => {
      const [isApproved, owner] = await Promise.all([platform.isApprovedOrganizer(account), platform.owner()]);
      return { isApproved, isOwner: owner === account };
    },
    `roles-${account}`,
    (log) => log.name === 'OrganizerApprovalChanged' && log.args.account === account,
  );

  if (error) return <p role="alert">{describeError(error)}</p>;
  if (!roles) return <p role="status">Se încarcă…</p>;
  return (
    <>
      <PendingMoney amount={pending} />
      <OwnEvents account={account} />
      <section className="panel" aria-labelledby="create-title">
        <h2 id="create-title">Eveniment nou</h2>
        {roles.isApproved ? (
          <CreateEventForm />
        ) : (
          <p>
            Contul tău nu e aprobat ca organizator. Trimite-i administratorului adresa <code>{account}</code>; după
            aprobare, formularul apare aici.
          </p>
        )}
      </section>
      {roles.isOwner && (
        <section className="panel" aria-labelledby="approve-title">
          <h2 id="approve-title">Aprobă organizatori</h2>
          <ApproveOrganizer />
        </section>
      )}
    </>
  );
}

function OwnEvents({ account }) {
  const { data: events, error } = useChainData(
    async (previous, logs) => {
      const changedIds = new Set((logs ?? []).map((log) => Number(log.args.eventId)));
      return getEvents(previous, changedIds);
    },
    'events',
    (log) => ['EventCreated', 'TicketSold', 'EventCancelled', 'ProceedsClaimed'].includes(log.name),
  );
  const own = events?.filter((event) => event.organizer === account).reverse();
  return (
    <section className="own-events" aria-labelledby="own-title">
      <h2 id="own-title">Evenimentele mele</h2>
      {error && <p role="alert">{describeError(error)}</p>}
      {!own && !error && <p role="status">Se încarcă…</p>}
      {own?.length === 0 && <p>Nu ai publicat niciun eveniment.</p>}
      <ul>
        {own?.map((event) => (
          <OwnEvent key={event.id} event={event} />
        ))}
      </ul>
    </section>
  );
}

function OwnEvent({ event }) {
  const { now } = useChain();
  const openTransaction = useTransaction();
  const status = getEventStatus(event, now);
  const income = event.price * BigInt(event.sold);

  const cancel = () =>
    openTransaction({
      title: `Anulezi ${event.name}?`,
      note: `Anularea e definitivă. ${
        event.sold === 0
          ? 'Nu s-a vândut niciun bilet.'
          : `Bilete vândute: ${formatNumber(event.sold)}. Posesorii își pot lua banii înapoi (${formatEth(income)} în total), iar tu nu mai primești încasările.`
      }`,
      done: 'Evenimentul e anulat. Posesorii își pot cere banii înapoi.',
      steps: [{ label: 'Anulezi evenimentul', method: 'cancelEvent', args: [event.id] }],
    });

  const claim = () =>
    openTransaction({
      title: `Încasările de la ${event.name}`,
      done: 'Suma a trecut la „Bani de retras”. Apasă „Retrage” ca să ajungă în contul tău.',
      steps: [{ label: `Ceri ${formatEth(income)}`, method: 'claimProceeds', args: [event.id] }],
    });

  return (
    <li className="own-event">
      <div>
        <h3>
          <Link to={`/eveniment/${event.id}`}>{event.name}</Link>
        </h3>
        <p>
          {formatDate(event.startsAt)}, ora {formatTime(event.startsAt)}
        </p>
      </div>
      <p>
        <strong>{status.text}</strong>
        <br />
        {event.sold === 1 ? '1 vândut' : `${formatNumber(event.sold)} vândute`} din {formatNumber(event.capacity)}
      </p>
      <p>
        <strong>{formatEth(income)}</strong>
        <br />
        {event.cancelled ? 'de rambursat' : event.proceedsClaimed ? 'încasați' : 'încasări'}
      </p>
      <div className="own-event__actions">
        {!event.cancelled && isCheckInOpen(event, now) && (
          <Link className="button" to="/intrare">
            Verifică bilete
          </Link>
        )}
        {!event.cancelled && status.key !== 'ended' && (
          <button type="button" className="button button--quiet" onClick={cancel}>
            Anulează<span className="visually-hidden"> {event.name}</span>
          </button>
        )}
        {status.key === 'ended' && !event.proceedsClaimed && income > 0n && (
          <button type="button" className="button" onClick={claim}>
            Cere încasările<span className="visually-hidden"> de la {event.name}</span>
          </button>
        )}
      </div>
    </li>
  );
}

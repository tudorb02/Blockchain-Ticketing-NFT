import { platform } from './contracts';
import { NETWORK } from './config';
import { CHECK_IN_RESULTS } from './checkinResults';
import { formatEth } from '../format';

// Fiecare eroare din contract, cu ce are de făcut utilizatorul.
export const CONTRACT_ERRORS = {
  OrganizerNotApproved: () => 'Contul tău nu este aprobat ca organizator. Cere aprobarea administratorului platformei.',
  InvalidEventParams: () =>
    'Datele evenimentului nu sunt valide. Verifică numele, datele (începutul în viitor, sfârșitul după început, în cel mult 2 ani), prețul și numărul de bilete.',
  EventNotFound: () => 'Evenimentul nu există. Întoarce-te la lista de evenimente.',
  TicketNotFound: () => 'Biletul nu există. Verifică numărul sau codul biletului.',
  NotOrganizer: () => 'Doar organizatorul evenimentului poate face asta. Conectează contul cu care l-ai creat.',
  NotTicketHolder: () => 'Biletul nu este în contul conectat. Schimbă contul în MetaMask.',
  EventIsCancelled: () => 'Evenimentul a fost anulat. Dacă ai bilet, cere banii înapoi din „Biletele mele”.',
  EventNotCancelled: () => 'Evenimentul nu este anulat, deci nu se fac rambursări. Poți pune biletul la vânzare.',
  SalesClosed: () => 'Vânzarea s-a închis pentru că evenimentul a început. Caută un bilet la revânzare.',
  EventHasEnded: () => 'Evenimentul s-a încheiat, deci acțiunea nu mai este posibilă.',
  EventNotEnded: () => 'Evenimentul nu s-a încheiat încă. Încasările se pot cere după ora de sfârșit.',
  SoldOut: () => 'Biletele s-au epuizat. Caută un bilet la revânzare.',
  WalletLimitReached: () => 'Ai atins limita de bilete pentru un cont la acest eveniment. Poți cumpăra de la revânzare.',
  WrongPayment: ([expected]) => `Prețul s-a schimbat: acum este ${formatEth(expected)}. Închide și încearcă din nou.`,
  InvalidResalePrice: ([maxAllowed]) => `Prețul nu este permis. Alege o sumă între 0 și ${formatEth(maxAllowed)}.`,
  NotListed: () => 'Biletul nu mai este la vânzare. Alege altul din listă.',
  CannotBuyOwnTicket: () => 'Acesta este biletul tău. Îl poți retrage de la vânzare din „Biletele mele”.',
  TicketAlreadyUsed: () => 'Biletul a fost deja folosit la intrare și nu mai poate fi vândut.',
  AlreadyRefunded: () => 'Rambursarea a fost deja înregistrată. Dacă nu ai primit banii, apasă „Retrage”.',
  AlreadyClaimed: () => 'Încasările au fost deja înregistrate. Dacă nu ai primit banii, apasă „Retrage”.',
  NothingToWithdraw: () => 'Nu ai bani de retras. Probabil i-ai retras deja.',
  TransferFailed: () => 'Contul tău nu a acceptat banii. Suma rămâne în contract; încearcă din nou.',
  CheckInRejected: ([status]) => {
    const result = CHECK_IN_RESULTS[Number(status)];
    return `${result.title}. ${result.advice}`;
  },
  StalePrice: () => 'Prețul în dolari nu este disponibil acum. Poți continua: plata se face în ETH.',
  OwnableUnauthorizedAccount: () => 'Doar administratorul platformei poate aproba organizatori. Conectează contul lui.',
};

/** Eroarea contractului ({ name, args }), dacă există una. */
function findContractError(error) {
  if (error?.revert) return error.revert;
  // MetaMask și nodurile pun datele erorii în locuri diferite.
  const data = [error?.data, error?.info?.error?.data, error?.info?.error?.data?.data, error?.data?.data].find(
    (value) => typeof value === 'string' && value.length >= 10,
  );
  return data ? platform.interface.parseError(data) : null;
}

const NODE_ERROR = /failed to fetch|fetch failed|networkerror|load failed|econnrefused/i;

/** Transformă orice eroare într-o propoziție care spune ce s-a întâmplat și ce urmează. */
export function describeError(error) {
  const code = error?.code;
  const walletCode = error?.info?.error?.code ?? error?.error?.code ?? code;
  const text = `${error?.message} ${error?.info?.error?.message ?? ''}`;

  if (code === 'ACTION_REJECTED' || walletCode === 4001) {
    return 'Ai refuzat cererea în MetaMask. Nu s-a plătit nimic; poți încerca din nou.';
  }
  if (walletCode === -32002) return 'MetaMask are deja o cerere deschisă. Deschide extensia și răspunde la ea.';

  const contractError = findContractError(error);
  if (contractError && CONTRACT_ERRORS[contractError.name]) {
    return CONTRACT_ERRORS[contractError.name](contractError.args);
  }

  if (code === 'INSUFFICIENT_FUNDS' || /insufficient funds/i.test(text)) return NOT_ENOUGH_ETH;
  if (code === 'TRANSACTION_REPLACED') {
    return 'Tranzacția a fost anulată sau înlocuită din MetaMask, deci nu a avut efect. Poți încerca din nou.';
  }
  if (code === 'TRANSACTION_DROPPED') {
    return 'Rețeaua a renunțat la tranzacție și nu s-a plătit nimic. Încearcă din nou.';
  }
  if (code === 'NONCE_EXPIRED' || /nonce too (low|high)/i.test(text)) {
    return 'MetaMask și rețeaua nu mai sunt sincronizate. În MetaMask: Setări, Avansat, „Șterge datele din fila Activitate”, apoi încearcă din nou.';
  }
  if (error?.receipt?.status === 0) {
    return 'Contractul a refuzat tranzacția: starea s-a schimbat între timp. S-a plătit doar comisionul. Reîncarcă pagina și verifică.';
  }
  if (['NETWORK_ERROR', 'SERVER_ERROR', 'TIMEOUT'].includes(code) || NODE_ERROR.test(text)) {
    return `Nodul ${NETWORK.name} nu răspunde. Verifică dacă rulează și conexiunea la internet, apoi încearcă din nou.`;
  }
  return `Ceva nu a mers: ${error?.shortMessage ?? error?.message ?? 'eroare necunoscută'}. Încearcă din nou.`;
}

export const NOT_ENOUGH_ETH = 'Nu ai destul ETH pentru sumă și comision. Adaugă ETH în cont sau schimbă contul.';

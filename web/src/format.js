import { formatEther, parseEther } from 'ethers';

const withComma = (number) => number.replace(/\.0$/, '').replace('.', ',');

/** Suma exactă, pentru prețuri și plăți. */
export const formatEth = (wei) => `${withComma(formatEther(wei))} ETH`;

/** Suma trunchiată la 6 zecimale, pentru sold și comisioane. */
export function formatEthShort(wei) {
  const step = 10n ** 12n;
  if (wei > 0n && wei < step) return 'sub 0,000001 ETH';
  return `${withComma(formatEther((wei / step) * step))} ETH`;
}

/** Dolari, din prețul unui ETH în cenți. */
export function formatUsd(wei, centsPerEth) {
  const dollars = Number((wei * centsPerEth) / 10n ** 18n) / 100;
  return `${dollars.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

/** Citește o sumă în ETH scrisă de utilizator ("0,05" sau "0.05"). Întoarce null dacă nu e validă. */
export function parseEth(text) {
  const value = text.trim().replace(',', '.');
  return /^\d{1,9}(\.\d{1,18})?$/.test(value) ? parseEther(value) : null;
}

/** 1 bilet, 2 bilete, 20 de bilete */
export function countOf(number, one, many) {
  if (number === 1) return `1 ${one}`;
  const rest = number % 100;
  const needsDe = number !== 0 && (rest === 0 || rest >= 20);
  return `${number.toLocaleString('ro-RO')} ${needsDe ? 'de ' : ''}${many}`;
}

export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

const format = (options) => {
  const formatter = new Intl.DateTimeFormat('ro-RO', options);
  return (seconds) => formatter.format(new Date(seconds * 1000));
};
export const formatDay = format({ day: 'numeric' });
export const formatMonth = format({ month: 'long' });
export const formatWeekday = format({ weekday: 'long' });
export const formatTime = format({ hour: '2-digit', minute: '2-digit' });
export const formatDate = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

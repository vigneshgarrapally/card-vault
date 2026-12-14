import { formatDayMonth } from '@/data/dates';
import type { Prefs } from '@/data/prefs';
import { plural } from '@/data/wallet';

/** One-line status under each Profile row. */

export const banksSummary = (n: number) => `${plural(n, 'bank')} · helplines, delete`;

export const peopleSummary = (people: readonly { name: string }[]) =>
  people.map((p) => p.name).join(', ');

const LOCKS: Record<Prefs['lockDelayMs'], string> = {
  0: 'locks instantly',
  30_000: 'locks after 30 s',
  60_000: 'locks after 1 min',
  300_000: 'locks after 5 min',
};

export const securitySummary = (fingerprint: boolean, lockDelayMs: Prefs['lockDelayMs']) =>
  `Fingerprint ${fingerprint ? 'on' : 'off'} · ${LOCKS[lockDelayMs]}`;

const timeOfDay = (d: Date) => {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${String(h % 12 || 12)}:${m} ${h < 12 ? 'am' : 'pm'}`;
};

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** When the newest copy on the phone was made: the time if today, else the date. */
export const copyWhen = (lastCopy: Date, today: Date) =>
  sameDay(lastCopy, today) ? timeOfDay(lastCopy) : formatDayMonth(lastCopy);

export function backupSummary(lastExport: Date | null, lastCopy: Date | null, today: Date) {
  const exp = lastExport ? `Last export ${formatDayMonth(lastExport)}` : 'No export yet';
  return `${exp} · ${lastCopy ? `copy on phone ${copyWhen(lastCopy, today)}` : 'no copy on phone yet'}`;
}

export const archivedSummary = (n: number) => (n ? `${String(n)} hidden` : 'Nothing archived');

export function personSummary(p: {
  is_self: number;
  accounts: number;
  cards: number;
  gifts: number;
}) {
  const parts = [
    p.is_self ? 'You' : '',
    p.accounts ? plural(p.accounts, 'account') : '',
    p.cards ? plural(p.cards, 'card') : '',
    p.gifts ? plural(p.gifts, 'gift card') : '',
  ].filter(Boolean);
  return parts.join(' · ') || 'Nothing saved yet';
}

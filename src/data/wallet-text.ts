import { isBillPaid } from './bill';
import { overdueDues } from './bill-status';
import type { CardSummary } from './cards';
import { daysBetween, formatDayMonth, fullMonth, monthName, nextDueDate } from './dates';
import { isExpired } from './validation';

/** Bills turn amber this many days ahead (same window as the banner). */
const BILL_WARN_DAYS = 7;
const EXPIRY_WARN_DAYS = 30;

export type Tone = 'warn' | 'bad';

/** A card's second line: what it shows, what a screen reader says, and its colour. */
export interface Status {
  text: string;
  spoken: string;
  tone: Tone | null;
}

/** People as initial circles: at most 3, then "+N". */
export function initials(names: string[]): string[] {
  const shown = names.slice(0, 3).map((n) => n.charAt(0).toUpperCase());
  return names.length > 3 ? [...shown, `+${String(names.length - 3)}`] : shown;
}

/**
 * A credit card's bill as Banks shows it (add-ons and debit cards have none): the latest overdue
 * bill (tracked, due date passed, not marked; same rule as Overview), else the next one. `soon` =
 * tracked, unpaid and due within 7 days. Tracking off: `untracked`, never a warning.
 */
export interface WalletBill {
  due: Date;
  /** Days from today to the due date (negative once overdue). */
  days: number;
  state: 'overdue' | 'soon' | 'later' | 'paid' | 'untracked';
}

export function walletBill(c: CardSummary, today: Date): WalletBill | null {
  if (c.kind !== 'credit' || c.due_day === null) return null;
  const tracked = c.track_bill_paid === 1;
  const late = tracked ? overdueDues({ ...c, due_day: c.due_day }, today).at(-1) : undefined;
  const due = late ?? nextDueDate(c.due_day, today);
  const days = daysBetween(today, due);
  const state = late
    ? 'overdue'
    : !tracked
      ? 'untracked'
      : isBillPaid(c, due)
        ? 'paid'
        : days <= BILL_WARN_DAYS
          ? 'soon'
          : 'later';
  return { due, days, state };
}

const spokenDate = (d: Date) => `${String(d.getDate())} ${fullMonth(d.getMonth())}`;

/**
 * The one thing worth saying about a card, or null: expired, an overdue bill, an unpaid bill
 * within 7 days, expiring within 30 days, paid, the next bill date (muted when not tracked).
 */
export function cardStatus(c: CardSummary, today: Date): Status | null {
  if (isExpired(c.expiry_month, c.expiry_year, today)) {
    return { text: 'Expired', spoken: 'expired', tone: 'bad' };
  }
  const b = walletBill(c, today);
  if (b?.state === 'overdue') {
    return {
      text: `Overdue · was due ${formatDayMonth(b.due)}`,
      spoken: `bill overdue, was due ${spokenDate(b.due)}`,
      tone: 'bad',
    };
  }
  const paid = b?.state === 'paid';
  const bill = b && {
    text: `Bill due ${formatDayMonth(b.due)}`,
    spoken: `bill due ${spokenDate(b.due)}`,
  };
  if (bill && b.state === 'soon') return { ...bill, tone: 'warn' };
  const lastDay = new Date(c.expiry_year, c.expiry_month, 0);
  if (daysBetween(today, lastDay) <= EXPIRY_WARN_DAYS) {
    return {
      text: `Expires ${monthName(c.expiry_month)} ${String(c.expiry_year).slice(-2)}`,
      spoken: `expires ${fullMonth(c.expiry_month - 1)} ${String(c.expiry_year)}`,
      tone: null,
    };
  }
  if (paid) return { text: 'Paid', spoken: 'bill paid', tone: null };
  return bill ? { ...bill, tone: null } : null;
}

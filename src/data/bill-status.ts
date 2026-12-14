import { dayInMonth, daysBetween, fromIsoDate, isoDate } from './dates';

/** Due within this many days (today counts) and not paid: "Due soon". */
const SOON_DAYS = 7;

/** A marked bill, as bill_payments stores it. */
interface Mark {
  due_date: string;
  marked_at: string;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Bills count from the earlier of the day the card was added and its first marked due date. */
export function trackingSince(createdAt: string, firstMarkedDue: string | null | undefined): Date {
  const added = startOfDay(new Date(createdAt));
  const first = firstMarkedDue ? fromIsoDate(firstMarkedDue) : null;
  return first && first < added ? first : added;
}

type BillStatus = 'overdue' | 'dueSoon' | 'upcoming' | 'paid';

export interface CycleBill {
  due: Date;
  status: BillStatus;
  /** Days from today to the due date (negative once it has passed). */
  days: number;
  markedAt: Date | null;
}

/**
 * A tracked card's bills worth showing this month: last month's bill while it's still not marked
 * (overdue until marked), this month's bill, and next month's when it's due within 7 days after
 * this month's has passed. Bills due before `since` don't count.
 */
export function cycleBills(
  dueDay: number,
  marks: readonly Mark[],
  since: Date,
  today: Date,
): CycleBill[] {
  const t = startOfDay(today);
  const marked = new Map(marks.map((m) => [m.due_date, new Date(m.marked_at)]));
  const bill = (due: Date, status: BillStatus): CycleBill => ({
    due,
    status,
    days: daysBetween(t, due),
    markedAt: marked.get(isoDate(due)) ?? null,
  });
  const isPaid = (due: Date) => marked.has(isoDate(due));
  const open = (due: Date) =>
    bill(due, isPaid(due) ? 'paid' : daysBetween(t, due) <= SOON_DAYS ? 'dueSoon' : 'upcoming');
  const [y, m] = [t.getFullYear(), t.getMonth()];
  const prev = dayInMonth(y, m - 1, dueDay);
  const cycle = dayInMonth(y, m, dueDay);
  const next = dayInMonth(y, m + 1, dueDay);

  const out: CycleBill[] = [];
  if (prev >= since && !isPaid(prev)) out.push(bill(prev, 'overdue'));
  if (cycle >= t) return [...out, open(cycle)];
  if (isPaid(cycle)) out.push(bill(cycle, 'paid'));
  else if (cycle >= since) out.push(bill(cycle, 'overdue'));
  else return [...out, open(next)]; // this month's bill came before tracking
  if (!isPaid(next) && daysBetween(t, next) <= SOON_DAYS) out.push(bill(next, 'dueSoon'));
  return out;
}

/** A tracked card's due, unmarked bills (oldest first), from its card row's `paid_dues`. */
export function overdueDues(
  c: { due_day: number; paid_dues: string | null; created_at: string },
  today: Date,
): Date[] {
  const dues = c.paid_dues?.split(',') ?? [];
  const since = trackingSince(c.created_at, [...dues].sort()[0]);
  const marks = dues.map((due_date) => ({ due_date, marked_at: '' }));
  return cycleBills(c.due_day, marks, since, today)
    .filter((b) => b.status === 'overdue')
    .map((b) => b.due);
}

export type CellStatus = 'onTime' | 'late' | 'notMarked' | 'due' | 'before' | 'future';

export interface HistoryCell {
  due: Date;
  status: CellStatus;
  markedAt: Date | null;
  /** Days after the due date it was marked; 0 when on time. */
  daysLate: number;
}

export interface PaymentHistory {
  /** Oldest year first; 12 cells each, January to December. */
  years: { year: number; cells: HistoryCell[] }[];
  /** In the last 12 months (this month included). */
  late: number;
  notMarked: number;
}

/**
 * One cell per month (the bill due that month): on time = marked on or before the due date,
 * late = marked after it, not marked = due passed with no mark, due = the open bill, future =
 * later bills, before = due before tracking started (and never marked).
 */
export function paymentHistory(
  dueDay: number,
  marks: readonly Mark[],
  since: Date,
  today: Date,
): PaymentHistory {
  const t = startOfDay(today);
  const marked = new Map(marks.map((m) => [m.due_date, new Date(m.marked_at)]));
  let openSeen = false;
  const cellFor = (year: number, month: number): HistoryCell => {
    const due = dayInMonth(year, month, dueDay);
    const markedAt = marked.get(isoDate(due)) ?? null;
    if (markedAt) {
      const late = Math.max(0, daysBetween(due, markedAt));
      return { due, status: late ? 'late' : 'onTime', markedAt, daysLate: late };
    }
    const cell = (status: CellStatus): HistoryCell => ({ due, status, markedAt, daysLate: 0 });
    if (due < t) return cell(due < since ? 'before' : 'notMarked');
    if (openSeen) return cell('future');
    openSeen = true;
    return cell('due');
  };
  // Last year and this one: the last 12 months always fit.
  const years = [t.getFullYear() - 1, t.getFullYear()].map((year) => ({
    year,
    cells: Array.from({ length: 12 }, (_, i) => cellFor(year, i)),
  }));
  const recent = years
    .flatMap((y) => y.cells)
    .filter((c) => {
      const back = (t.getFullYear() - c.due.getFullYear()) * 12 + t.getMonth() - c.due.getMonth();
      return back >= 0 && back < 12;
    });
  return {
    years,
    late: recent.filter((c) => c.status === 'late').length,
    notMarked: recent.filter((c) => c.status === 'notMarked').length,
  };
}

import { isBillPaid, type BillTracking } from '@/data/bill';
import { overdueDues } from '@/data/bill-status';
import { dayInMonth, daysBetween, formatDayMonth, fromIsoDate, nextDueDate } from '@/data/dates';

const HOUR = 9;
const EXPIRY_DAYS = 30;
/** Gift cards remind this many days before they expire. */
const GIFT_DAYS = [30, 7] as const;
/**
 * Bills remind daily for this many days from today (one alarm a day per card), then only each
 * later bill's first reminder, for BILL_MONTHS bills. The plan is rebuilt on every unlock and change.
 * shortcut: the cap keeps alarms near 20 a card (Android caps them per app); a vault left unopened
 * for over two weeks gets each bill's first reminder only, until it's opened.
 */
const DAILY_DAYS = 14;
const BILL_MONTHS = 6;

export interface ReminderCard extends BillTracking {
  id: string;
  name: string;
  nickname: string | null;
  owner: string;
  kind: 'credit' | 'debit';
  primary_card_id: string | null;
  due_day: number | null;
  remind_days_before: number | null;
  expiry_month: number;
  expiry_year: number;
  created_at: string;
}

export interface ReminderGift {
  id: string;
  brand: string;
  owner: string;
  expiry_date: string;
}

export interface Reminder {
  kind: 'bill' | 'expiry' | 'gift';
  /** What tapping it opens (after Unlock). */
  href: `/card/${string}` | `/gift/${string}`;
  at: Date;
  title: string;
  body: string;
}

const at9 = (d: Date, minusDays: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() - minusDays, HOUR);

/** The next `count` due dates whose reminder (due day minus `before` days, 9:00) is after `now`. */
export function billDates(dueDay: number, before: number, now: Date, count: number) {
  const out: { due: Date; remindAt: Date }[] = [];
  for (let m = now.getMonth(); out.length < count; m++) {
    const due = dayInMonth(now.getFullYear(), m, dueDay);
    const remindAt = at9(due, before);
    if (remindAt > now) out.push({ due, remindAt });
  }
  return out;
}

const dueIn = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${String(days)} days`;

/**
 * The one bill reminder for a tracked card on `day`, or null: its latest bill that is overdue
 * that day and not marked (the older bill first), else the next unpaid bill due within `before` days.
 */
function billOn(c: ReminderCard & { due_day: number }, before: number, day: Date, label: string) {
  const base = { kind: 'bill' as const, href: `/card/${c.id}` as const, at: at9(day, 0) };
  const late = overdueDues(c, day).at(-1);
  if (late) {
    return {
      ...base,
      title: `${label} bill not marked paid`,
      body: `${c.owner} · was due ${formatDayMonth(late)}`,
    };
  }
  const due = nextDueDate(c.due_day, day);
  const days = daysBetween(day, due);
  if (days > before || isBillPaid(c, due)) return null;
  return {
    ...base,
    title: `${label} bill due ${dueIn(days)}`,
    body: `${c.owner} · due ${formatDayMonth(due)}`,
  };
}

/** Daily bill reminders for the next DAILY_DAYS days, then each later bill's first reminder. */
function billReminders(c: ReminderCard & { due_day: number }, before: number, now: Date) {
  const label = c.nickname ?? c.name;
  const out: Reminder[] = [];
  for (let k = 0; k < DAILY_DAYS; k++) {
    const r = billOn(c, before, at9(now, -k), label);
    if (r && r.at > now) out.push(r);
  }
  const after = at9(now, -DAILY_DAYS);
  after.setHours(0);
  for (const { due, remindAt } of billDates(c.due_day, before, after, BILL_MONTHS)) {
    if (isBillPaid(c, due)) continue;
    out.push({
      kind: 'bill',
      href: `/card/${c.id}`,
      at: remindAt,
      title: `${label} bill due in ${String(before)} days`,
      body: `${c.owner} · due ${formatDayMonth(due)}`,
    });
  }
  return out;
}

/**
 * Every reminder to schedule: unpaid bills for tracked primary credit cards (add-ons share them),
 * daily from N days before the due date until marked paid, and
 * expiry 30 days before the end of the expiry month. Card name and owner only, never numbers.
 */
export function planReminders(
  cards: readonly ReminderCard[],
  { today }: { today: Date },
): Reminder[] {
  const out: Reminder[] = [];
  for (const c of cards) {
    const label = c.nickname ?? c.name;
    const before = c.remind_days_before;
    // Tracking off: no bill reminders (Bills decision, 12 Dec).
    if (c.kind === 'credit' && !c.primary_card_id && c.due_day && before && c.track_bill_paid) {
      out.push(...billReminders({ ...c, due_day: c.due_day }, before, today));
    }
    const lastDay = new Date(c.expiry_year, c.expiry_month, 0);
    const expiryAt = at9(lastDay, EXPIRY_DAYS);
    if (expiryAt > today) {
      out.push({
        kind: 'expiry',
        href: `/card/${c.id}`,
        at: expiryAt,
        title: `${label} expires soon`,
        body: `${c.owner} · expires in ${String(EXPIRY_DAYS)} days`,
      });
    }
  }
  return out;
}

/** Gift cards: 30 and 7 days before expiry, at 9:00. Brand and owner only, never numbers or amounts. */
export function planGiftReminders(
  gifts: readonly ReminderGift[],
  { today }: { today: Date },
): Reminder[] {
  return gifts.flatMap((g) => {
    const expires = fromIsoDate(g.expiry_date);
    return GIFT_DAYS.map((n): Reminder => ({
      kind: 'gift',
      href: `/gift/${g.id}`,
      at: at9(expires, n),
      title: `${g.brand} gift card expires in ${String(n)} days`,
      body: `${g.owner} · expires ${formatDayMonth(expires)}`,
    })).filter((r) => r.at > today);
  });
}

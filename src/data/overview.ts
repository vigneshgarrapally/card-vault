import type { Account } from './accounts';
import { cycleBills, trackingSince, type CycleBill } from './bill-status';
import type { BillPayment } from './bill-payments';
import type { CardSummary } from './cards';
import {
  dayInMonth,
  daysBetween,
  formatDayMonth,
  fullMonth,
  fromIsoDate,
  isoDate,
  monthName,
  nextDueDate,
} from './dates';
import type { GiftCard } from './gift-cards';
import { formatRupees } from './money';
import type { Person } from './people';
import { plural } from './wallet';
import type { Tone } from './wallet-text';

/** Expiring: cards and gift cards this many days ahead. */
const EXPIRING_DAYS = 30;

/** One piece of a row's second line; the pieces are shown joined by " · ". */
interface Part {
  text: string;
  tone: Tone | null;
}

export interface OverviewRow {
  key: string;
  href: `/card/${string}` | `/gift/${string}`;
  kind: 'credit' | 'debit' | 'gift';
  title: string;
  last4: string | null;
  parts: Part[];
  /** Spoken: title, last 4 and the second line. */
  label: string;
  /** Overdue and Due soon bills only. */
  mark?: { cardId: string; due: string; label: string };
}

interface Input {
  people: readonly Person[];
  accounts: readonly Account[];
  cards: readonly CardSummary[];
  gifts: readonly GiftCard[];
  payments: readonly BillPayment[];
  today: Date;
}

const part = (text: string, tone: Tone | null = null): Part => ({ text, tone });

function row(r: Omit<OverviewRow, 'label'>): OverviewRow {
  const name = r.last4 ? `${r.title} ending ${r.last4}` : r.title;
  return { ...r, label: [name, ...r.parts.map((p) => p.text)].join(', ') };
}

const dueIn = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${String(days)} days`;
const isTracked = (c: CardSummary): c is CardSummary & { due_day: number } =>
  c.track_bill_paid === 1 && c.due_day !== null;

/** The Overview tab (design O1–O3): numbers, this month's bills, and what's expiring. */
export function buildOverview({ people, accounts, cards, gifts, payments, today }: Input) {
  const owner = (id: string) => people.find((p) => p.id === id)?.name ?? '';
  const brands = new Set(gifts.map((g) => g.brand_id));
  const tiles = {
    banks: new Set([...accounts, ...cards].map((x) => x.bank_id)).size,
    accounts: accounts.length,
    credit: cards.filter((c) => c.kind === 'credit').length,
    debit: cards.filter((c) => c.kind === 'debit').length,
    giftValue: gifts.reduce((sum, g) => sum + g.balance_paise, 0),
    giftCards: gifts.length,
    giftBrands: brands.size,
  };

  // Primary credit cards only: add-ons share their primary's bill; unlinked add-ons have none.
  const primaries = cards.filter(
    (c) => c.kind === 'credit' && !c.is_addon && c.primary_card_id === null,
  );
  const tracked = primaries.filter(isTracked);
  const billRow = (c: CardSummary, b: CycleBill) => {
    const parts = [part(owner(c.person_id)), part(`due ${formatDayMonth(b.due)}`)];
    if (b.status === 'overdue') parts.push(part(`${plural(-b.days, 'day')} overdue`, 'bad'));
    if (b.status === 'dueSoon') parts.push(part(dueIn(b.days), 'warn'));
    if (b.status === 'paid') {
      parts.push(part('Paid'));
      if (b.markedAt) parts.push(part(`marked ${formatDayMonth(b.markedAt)}`));
    }
    const markable = b.status === 'overdue' || b.status === 'dueSoon';
    const due = formatDayMonth(b.due);
    return row({
      key: `${c.id}:${isoDate(b.due)}`,
      href: `/card/${c.id}`,
      kind: 'credit',
      title: c.name,
      last4: c.last4,
      parts,
      ...(markable && {
        mark: {
          cardId: c.id,
          due: isoDate(b.due),
          label: `Mark ${c.name} ending ${c.last4} paid for ${due}`,
        },
      }),
    });
  };
  const bills = tracked
    .flatMap((c) => {
      const mine = payments.filter((p) => p.card_id === c.id);
      const since = trackingSince(c.created_at, mine[0]?.due_date);
      return cycleBills(c.due_day, mine, since, today).map((b) => ({ c, b }));
    })
    .sort((x, y) => x.b.due.getTime() - y.b.due.getTime());
  const group = (status: CycleBill['status']) =>
    bills.filter(({ b }) => b.status === status).map(({ c, b }) => billRow(c, b));

  // "All paid": the soonest bill after this month's that isn't marked yet.
  const after = (c: CardSummary & { due_day: number }) => {
    const next = nextDueDate(c.due_day, today);
    const marked = payments.some((p) => p.card_id === c.id && p.due_date === isoDate(next));
    return marked ? dayInMonth(next.getFullYear(), next.getMonth() + 1, c.due_day) : next;
  };
  const [soonest] = tracked
    .map((c) => ({ c, due: after(c) }))
    .sort((x, y) => x.due.getTime() - y.due.getTime());
  const paid = group('paid');

  const notTracked = primaries
    .filter((c) => !isTracked(c))
    .map((c) =>
      row({
        key: c.id,
        href: `/card/${c.id}`,
        kind: 'credit',
        title: c.name,
        last4: c.last4,
        parts: [
          part(owner(c.person_id)),
          part(
            c.due_day === null
              ? 'no due date'
              : `due ${formatDayMonth(nextDueDate(c.due_day, today))}`,
          ),
        ],
      }),
    );

  return {
    tiles,
    bills: {
      month: fullMonth(today.getMonth()),
      total: bills.length,
      paidCount: paid.length,
      overdue: group('overdue'),
      dueSoon: group('dueSoon'),
      upcoming: group('upcoming'),
      paid,
      notTracked,
      nextDue:
        bills.length > 0 && paid.length === bills.length && soonest
          ? `${soonest.c.name} ••${soonest.c.last4} on ${formatDayMonth(soonest.due)}`
          : null,
    },
    ...expiring(cards, gifts, owner, today),
  };
}

function expiring(
  cards: readonly CardSummary[],
  gifts: readonly GiftCard[],
  owner: (id: string) => string,
  today: Date,
) {
  const last4 = (n: string | null) => (n ? n.slice(-4) : null);
  const soonCards = cards.flatMap((c) => {
    const end = new Date(c.expiry_year, c.expiry_month, 0);
    const days = daysBetween(today, end);
    if (days < 0 || days > EXPIRING_DAYS) return [];
    return [
      {
        at: end,
        row: row({
          key: c.id,
          href: `/card/${c.id}`,
          kind: c.kind,
          title: c.name,
          last4: c.last4,
          parts: [
            part(owner(c.person_id)),
            part(`expires end of ${monthName(c.expiry_month)}`, 'warn'),
          ],
        }),
      },
    ];
  });
  const giftRow = (g: GiftCard, status: Part) =>
    row({
      key: g.id,
      href: `/gift/${g.id}`,
      kind: 'gift',
      title: g.brand,
      last4: last4(g.number),
      parts: [part(formatRupees(g.balance_paise)), status, part(g.owner)],
    });
  const dated = gifts.flatMap((g) =>
    g.expiry_date
      ? [
          {
            g,
            at: fromIsoDate(g.expiry_date),
            days: daysBetween(today, fromIsoDate(g.expiry_date)),
          },
        ]
      : [],
  );
  const soonGifts = dated
    .filter(({ days }) => days >= 0 && days <= EXPIRING_DAYS)
    .map(({ g, at, days }) => ({
      at,
      row: giftRow(g, part(days === 0 ? 'last day' : `${plural(days, 'day')} left`, 'warn')),
    }));
  const expired = dated.filter(({ g, days }) => days < 0 && g.balance_paise > 0);
  return {
    expiring: [...soonGifts, ...soonCards]
      .sort((x, y) => x.at.getTime() - y.at.getTime())
      .map((x) => x.row),
    expired: {
      rows: expired.map(({ g, at }) => giftRow(g, part(`expired ${formatDayMonth(at)}`, 'bad'))),
      total: expired.reduce((sum, { g }) => sum + g.balance_paise, 0),
    },
  };
}

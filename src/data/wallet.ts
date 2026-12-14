import { ACCOUNT_TYPE_LABEL, type Account } from './accounts';
import type { Bank } from './banks';
import type { CardSummary } from './cards';
import { formatDayMonth, monthName } from './dates';
import type { Person } from './people';
import { placeBankItems } from './wallet-order';
import { cardStatus, initials, walletBill, type Tone, type WalletBill } from './wallet-text';
import { isExpired, type Network } from './validation';

export interface WalletRow {
  id: string;
  href: `/card/${string}` | `/account/${string}`;
  /** Picks the type icon. */
  kind: 'account' | 'credit' | 'debit';
  title: string;
  last4: string;
  /** Second line, only when it says something. */
  sub: string | null;
  tone: Tone | null;
  /** Spoken label with the full context. */
  label: string;
}

/** A top-level row and the rows that sit under it (debit cards under an account, add-ons under a primary). */
interface WalletItem {
  row: WalletRow;
  children: WalletRow[];
}

export interface PersonSection {
  personId: string;
  /** Shown only in an Everyone view of a bank with more than one person's rows. */
  heading: string | null;
  /** Rows in the section, children included ("Brother · 4" when folded). */
  count: number;
  items: WalletItem[];
}

export interface BankGroup {
  bank: Bank;
  /** "2 accounts · 6 cards" (only the picked person's when a person chip is on). */
  summary: string;
  /** People as initial circles; none when a person chip is on. */
  initials: string[];
  /** "Was due 5 Dec" (bad) for an overdue bill, else "Due 18 Dec" (warn) for one due within 7 days. */
  due: { text: string; tone: Tone } | null;
  /** "HDFC Bank, 2 accounts, 6 cards, Self, Brother, bill due 15 Dec". */
  label: string;
  sections: PersonSection[];
}

interface Banner {
  href: `/card/${string}`;
  title: string;
  sub: string;
  tone: Tone;
}

export type WalletType = 'credit' | 'debit' | 'account';

export interface WalletFilters {
  bankId: string | null;
  personId: string | null;
  type: WalletType | null;
  network: Network | null;
}

export const NO_FILTERS: WalletFilters = {
  bankId: null,
  personId: null,
  type: null,
  network: null,
};

/** How many of Bank, Type and Network are on (the Filter chip's count). */
export const filterCount = (f: WalletFilters) =>
  [f.bankId, f.type, f.network].filter((v) => v !== null).length;

interface Input {
  banks: Bank[];
  people: Person[];
  accounts: Account[];
  cards: CardSummary[];
  query: string;
  filters: WalletFilters;
  today: Date;
}

const dueIn = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${String(days)} days`;

export const plural = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

const join = (sep: string, parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(sep);

export function buildWallet({ banks, people, accounts, cards, query, filters, today }: Input) {
  const f = filters;
  const myAccounts = accounts.filter(
    (a) =>
      (!f.personId || a.person_id === f.personId) &&
      (!f.type || f.type === 'account') &&
      !f.network,
  );
  const myCards = cards.filter(
    (c) =>
      (!f.personId || c.person_id === f.personId) &&
      (!f.type || f.type === c.kind) &&
      (!f.network || c.network === f.network),
  );
  const personName = new Map(people.map((p) => [p.id, p.name]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const bankById = new Map(banks.map((b) => [b.id, b]));
  const q = query.trim().toLowerCase();
  const hit = (...texts: (string | null)[]) => texts.some((t) => t?.toLowerCase().includes(q));

  /** Tracked bills worth a warning, the most pressing first: overdue (oldest first), then due soon. */
  const pressing = (cs: CardSummary[]) =>
    cs
      .map((c) => ({ c, b: walletBill(c, today) }))
      .filter((x): x is { c: CardSummary; b: WalletBill } =>
        Boolean(x.b && (x.b.state === 'overdue' || x.b.state === 'soon')),
      )
      .sort((x, y) => x.b.days - y.b.days);
  const expired = (c: CardSummary) => isExpired(c.expiry_month, c.expiry_year, today);

  /**
   * `parent`: the shown row it sits under. `flat`: a search result, or a row whose parent is
   * hidden, so its second line carries the full context ("HDFC · Debit · linked to … · Self").
   */
  const cardRow = (c: CardSummary, parent: Account | CardSummary | null, flat: boolean) => {
    const status = cardStatus(c, today);
    const owner = personName.get(c.person_id) ?? '';
    const bank = bankById.get(c.bank_id);
    const addon = c.is_addon === 1 || c.primary_card_id !== null;
    const primary = c.primary_card_id ? cardById.get(c.primary_card_id) : undefined;
    const account = c.linked_account_id ? accountById.get(c.linked_account_id) : undefined;
    const context = flat || (!parent && (primary ?? account) !== undefined);
    const relation = primary
      ? `Add-on of ${primary.name} ••${primary.last4}`
      : addon
        ? 'Add-on · primary not saved'
        : account
          ? `Debit · linked to ${ACCOUNT_TYPE_LABEL[account.type]} ••${account.last4}`
          : c.kind === 'credit'
            ? 'Credit'
            : 'Debit';
    // Under its parent the row only adds whose card it is, when that's someone else.
    const other = parent && parent.person_id !== c.person_id ? owner : null;
    const sub = context
      ? join(' · ', [bank?.short_code, relation, owner, status?.text])
      : join(' · ', [
          addon && (primary ? 'Add-on' : 'Add-on · primary not saved'),
          other,
          status?.text,
        ]) || null;
    const spokenRelation = primary
      ? `add-on of ${primary.name} ending ${primary.last4}`
      : addon
        ? 'add-on, primary not saved'
        : account && `under ${ACCOUNT_TYPE_LABEL[account.type]} account ending ${account.last4}`;
    const row: WalletRow = {
      id: c.id,
      href: `/card/${c.id}`,
      kind: c.kind,
      title: c.name,
      last4: c.last4,
      sub,
      tone: status?.tone ?? null,
      label: join(', ', [
        c.name,
        `${c.kind} card ending ${c.last4}`,
        context && bank?.name,
        spokenRelation,
        owner,
        status?.spoken,
      ]),
    };
    return row;
  };

  const accountRow = (a: Account, flat: boolean): WalletRow => {
    const title = `${ACCOUNT_TYPE_LABEL[a.type]} account`;
    const owner = personName.get(a.person_id) ?? '';
    const bank = bankById.get(a.bank_id);
    return {
      id: a.id,
      href: `/account/${a.id}`,
      kind: 'account',
      title,
      last4: a.last4,
      sub: flat ? join(' · ', [bank?.short_code, owner]) : null,
      tone: null,
      label: join(', ', [`${title} ending ${a.last4}`, flat && bank?.name, owner]),
    };
  };
  const row = (item: Account | CardSummary, parent: Account | CardSummary | null, flat: boolean) =>
    'kind' in item ? cardRow(item, parent, flat) : accountRow(item, flat);

  const groups: BankGroup[] = [];
  const results: WalletRow[] = [];
  for (const bank of banks) {
    if (f.bankId && bank.id !== f.bankId) continue;
    const bankHit = hit(bank.name);
    const accs = myAccounts
      .filter((a) => a.bank_id === bank.id && (bankHit || hit(a.last4, ACCOUNT_TYPE_LABEL[a.type])))
      .sort((a, b) => a.type.localeCompare(b.type));
    const crds = myCards
      .filter((c) => c.bank_id === bank.id && (bankHit || hit(c.name, c.nickname, c.last4)))
      .sort(
        (a, b) =>
          Number(expired(a)) - Number(expired(b)) ||
          b.kind.localeCompare(a.kind) ||
          a.name.localeCompare(b.name),
      );
    if (accs.length + crds.length === 0) continue;
    const ownerIds = new Set([...accs, ...crds].map((x) => x.person_id));
    const owners = f.personId ? [] : people.filter((p) => ownerIds.has(p.id)).map((p) => p.name);
    const counts = [
      accs.length ? plural(accs.length, 'account') : '',
      crds.length ? plural(crds.length, 'card') : '',
    ];
    const near = pressing(crds)[0]?.b;
    const late = near?.state === 'overdue';
    const sections = placeBankItems(accs, crds, people);
    if (q) {
      for (const s of sections) {
        for (const { item, children } of s.items) {
          results.push(row(item, null, true), ...children.map((ch) => row(ch, null, true)));
        }
      }
    }
    groups.push({
      bank,
      summary: join(' · ', counts),
      initials: initials(owners),
      due: near
        ? late
          ? { text: `Was due ${formatDayMonth(near.due)}`, tone: 'bad' }
          : { text: `Due ${formatDayMonth(near.due)}`, tone: 'warn' }
        : null,
      label: join(', ', [
        bank.name,
        ...counts,
        ...owners,
        near && `bill ${late ? 'overdue, was due' : 'due'} ${formatDayMonth(near.due)}`,
      ]),
      sections: sections.map((s) => ({
        personId: s.personId,
        heading: s.heading,
        count: s.items.reduce((n, i) => n + 1 + i.children.length, 0),
        items: s.items.map(({ item, children }) => ({
          row: row(item, null, false),
          children: children.map((ch) => row(ch, item, false)),
        })),
      })),
    });
  }

  let banner: Banner | null = null;
  const soonest = pressing(myCards)[0];
  const lapsed = myCards.find(expired);
  if (soonest) {
    const { c, b } = soonest;
    const where = `${bankById.get(c.bank_id)?.short_code ?? ''} · ${personName.get(c.person_id) ?? ''}`;
    banner =
      b.state === 'overdue'
        ? {
            href: `/card/${c.id}`,
            title: `${c.name} bill not marked paid`,
            sub: `Was due ${formatDayMonth(b.due)} · ${where}`,
            tone: 'bad',
          }
        : {
            href: `/card/${c.id}`,
            title: `${c.name} bill due ${dueIn(b.days)}`,
            sub: `Due ${formatDayMonth(b.due)} · ${where}`,
            tone: 'warn',
          };
  } else if (lapsed) {
    banner = {
      href: `/card/${lapsed.id}`,
      title: `${lapsed.name} expired in ${monthName(lapsed.expiry_month)}`,
      sub: 'Add the new expiry, or archive the old card.',
      tone: 'bad',
    };
  }
  return { groups, results: q ? results : null, banner };
}

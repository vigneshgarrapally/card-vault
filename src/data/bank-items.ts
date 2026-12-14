import type { Db } from '@/db/types';

import { ACCOUNT_TYPE_LABEL, type AccountType } from './accounts';
import { listBanks, type Bank } from './banks';
import { plural } from './wallet';

/** A card or account in a bank, archived ones included (bank settings, delete sheets). */
export interface BankItem {
  id: string;
  bank_id: string;
  title: string;
  /** "Credit card · Self" (without "· archived"). */
  meta: string;
  owner: string;
  archived: boolean;
  kind: 'card' | 'account';
}

interface Row {
  id: string;
  bank_id: string;
  kind: string;
  name: string;
  last4: string;
  owner: string;
  archived: number;
  rank: number;
}

const KIND_LABEL: Record<string, string> = {
  credit: 'Credit card',
  debit: 'Debit card',
  account: 'Account',
};

// rank: active before archived; credit, debit, then accounts; then people order.
async function allItems(db: Db, bankId?: string): Promise<BankItem[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT * FROM (
       SELECT c.id, c.bank_id, c.kind, c.name, c.last4, p.name AS owner, p.sort_order,
         c.archived_at IS NOT NULL AS archived, CASE c.kind WHEN 'credit' THEN 0 ELSE 1 END AS rank
       FROM cards c JOIN people p ON p.id = c.person_id
       UNION ALL
       SELECT a.id, a.bank_id, 'account', a.type, a.last4, p.name, p.sort_order,
         a.archived_at IS NOT NULL, 2
       FROM accounts a JOIN people p ON p.id = a.person_id)
     WHERE ? IS NULL OR bank_id = ?
     ORDER BY archived, rank, sort_order, name COLLATE NOCASE`,
    bankId ?? null,
    bankId ?? null,
  );
  return rows.map((r) => {
    const account = r.kind === 'account';
    return {
      id: r.id,
      bank_id: r.bank_id,
      title: `${account ? ACCOUNT_TYPE_LABEL[r.name as AccountType] : r.name} ••${r.last4}`,
      meta: `${KIND_LABEL[r.kind] ?? ''} · ${r.owner}`,
      owner: r.owner,
      archived: r.archived === 1,
      kind: account ? 'account' : 'card',
    };
  });
}

export const listBankItems = (db: Db, bankId: string) => allItems(db, bankId);

/** "2 cards · 1 account · 1 archived", "Nothing active · 3 archived", "Nothing saved yet". */
function counts(items: BankItem[]): string[] {
  const active = items.filter((i) => !i.archived);
  const archived = items.length - active.length;
  if (items.length === 0) return ['Nothing saved yet'];
  const cards = active.filter((i) => i.kind === 'card').length;
  const accounts = active.length - cards;
  return [
    ...(active.length === 0 ? ['Nothing active'] : []),
    ...(cards ? [plural(cards, 'card')] : []),
    ...(accounts ? [plural(accounts, 'account')] : []),
    ...(archived ? [`${String(archived)} archived`] : []),
  ];
}

/** Bank settings: "Self, Spouse · 2 cards · 1 account" (owners of what's active). */
export function bankLine(items: BankItem[]): string {
  const owners = [...new Set(items.filter((i) => !i.archived).map((i) => i.owner))];
  return [...(owners.length ? [owners.join(', ')] : []), ...counts(items)].join(' · ');
}

export interface BankSummary {
  bank: Bank;
  /** Something active uses it (so the wallet shows it). */
  inUse: boolean;
  summary: string;
}

/** Every bank, including those the wallet doesn't show. */
export async function listBankSummaries(db: Db): Promise<BankSummary[]> {
  const [banks, items] = await Promise.all([listBanks(db), allItems(db)]);
  return banks.map((bank) => {
    const mine = items.filter((i) => i.bank_id === bank.id);
    return {
      bank,
      inUse: mine.some((i) => !i.archived),
      summary: counts(mine).join(' · '),
    };
  });
}

import type { Db } from '@/db/types';

import { SELF_ID } from './people';
import { archive, upsert } from './store';

export type AccountType = 'savings' | 'salary' | 'current' | 'joint';

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  savings: 'Savings',
  salary: 'Salary',
  current: 'Current',
  joint: 'Joint',
};

export interface AccountFields {
  bank_id: string;
  person_id: string;
  /** Full name as per bank records (not the family owner). */
  holder_name: string | null;
  type: AccountType;
  /** Secret. */
  number: string;
  /** Secret. Per person per bank. */
  customer_id: string | null;
  ifsc: string | null;
  upi_id: string | null;
  branch: string | null;
  nominee: string | null;
  /** Secret. */
  notes: string | null;
}

/** An account without its secrets (number, customer ID, notes). */
export interface Account {
  id: string;
  bank_id: string;
  person_id: string;
  holder_name: string | null;
  type: AccountType;
  last4: string;
  ifsc: string | null;
  upi_id: string | null;
  branch: string | null;
  nominee: string | null;
  has_notes: number;
  /** Last two characters of the customer ID, for "••••••82"; the rest stays in the DB. */
  customer_id_end: string | null;
  archived_at: string | null;
}

const COLUMNS = `id, bank_id, person_id, holder_name, type, last4, ifsc, upi_id, branch, nominee,
  (notes IS NOT NULL AND notes != '') AS has_notes,
  CASE WHEN length(customer_id) > 0 THEN substr(customer_id, -2) END AS customer_id_end, archived_at`;

export const listAccounts = (db: Db) =>
  db.getAllAsync<Account>(`SELECT ${COLUMNS} FROM accounts WHERE archived_at IS NULL`);

export const getAccount = (db: Db, id: string) =>
  db.getFirstAsync<Account>(`SELECT ${COLUMNS} FROM accounts WHERE id = ?`, id);

/** Call only after a fresh fingerprint or password check. */
export const getAccountSecrets = (db: Db, id: string) =>
  db.getFirstAsync<{ number: string; notes: string | null; customer_id: string | null }>(
    'SELECT number, notes, customer_id FROM accounts WHERE id = ?',
    id,
  );

export const saveAccount = (db: Db, f: AccountFields, id?: string) =>
  upsert(db, 'accounts', id, {
    bank_id: f.bank_id,
    person_id: f.person_id,
    holder_name: f.holder_name,
    type: f.type,
    number: f.number,
    last4: f.number.slice(-4),
    customer_id: f.customer_id,
    ifsc: f.ifsc,
    upi_id: f.upi_id,
    branch: f.branch,
    nominee: f.nominee,
    notes: f.notes,
  });

/** The holder name last saved on one of Self's accounts: the suggestion for a new one. */
export async function lastSelfHolderName(db: Db): Promise<string | null> {
  const row = await db.getFirstAsync<{ holder_name: string }>(
    `SELECT holder_name FROM accounts WHERE person_id = ? AND holder_name != ''
     ORDER BY updated_at DESC LIMIT 1`,
    SELF_ID,
  );
  return row?.holder_name ?? null;
}

/** Secret: the customer ID this person already has at this bank, to pre-fill a new account. */
export async function customerIdAt(db: Db, bankId: string, personId: string) {
  const row = await db.getFirstAsync<{ customer_id: string }>(
    `SELECT customer_id FROM accounts WHERE bank_id = ? AND person_id = ? AND customer_id != ''
     ORDER BY updated_at DESC LIMIT 1`,
    bankId,
    personId,
  );
  return row?.customer_id ?? null;
}

export const archiveAccount = (db: Db, id: string) => archive(db, 'accounts', id);
export const restoreAccount = (db: Db, id: string) => archive(db, 'accounts', id, null);

export const listArchivedAccounts = (db: Db) =>
  db.getAllAsync<Account>(
    `SELECT ${COLUMNS} FROM accounts WHERE archived_at IS NOT NULL ORDER BY archived_at DESC`,
  );

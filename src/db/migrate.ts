import { BANK_CATALOG } from '@/data/bank-catalog';
import { SELF_ID } from '@/data/people';

import { GIFT_BRANDS_MIGRATION } from './gift-brand-sql';
import { HSBC_MIGRATION } from './hsbc-sql';
import type { Db } from './types';

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
/** A random UUID v4 in SQL, for rows a migration creates. */
const UUID_V4 = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

/** Numbered migrations: index + 1 is the schema version it produces. Append only. */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
  `
  CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, is_self INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE UNIQUE INDEX people_one_self ON people (is_self) WHERE is_self = 1;
  INSERT INTO people VALUES ('${SELF_ID}', 'Self', 1, 0, ${NOW}, ${NOW});
  CREATE TABLE banks (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, short_code TEXT NOT NULL,
    color TEXT NOT NULL, customer_id TEXT, helpline TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    bank_id TEXT NOT NULL REFERENCES banks (id), person_id TEXT NOT NULL REFERENCES people (id),
    type TEXT NOT NULL CHECK (type IN ('savings', 'salary', 'current', 'joint')),
    number TEXT NOT NULL, last4 TEXT NOT NULL, ifsc TEXT, upi_id TEXT, branch TEXT,
    nominee TEXT, notes TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, archived_at TEXT);
  CREATE TABLE cards (
    id TEXT PRIMARY KEY NOT NULL,
    bank_id TEXT NOT NULL REFERENCES banks (id), person_id TEXT NOT NULL REFERENCES people (id),
    kind TEXT NOT NULL CHECK (kind IN ('credit', 'debit')),
    name TEXT NOT NULL, nickname TEXT, number TEXT NOT NULL, last4 TEXT NOT NULL,
    network TEXT NOT NULL, expiry_month INTEGER NOT NULL, expiry_year INTEGER NOT NULL,
    name_on_card TEXT, cvv TEXT, notes TEXT,
    statement_day INTEGER, due_day INTEGER, credit_limit_paise INTEGER, remind_days_before INTEGER,
    linked_account_id TEXT REFERENCES accounts (id),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, archived_at TEXT);
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
  `
  ALTER TABLE cards ADD COLUMN variant TEXT;
  ALTER TABLE cards ADD COLUMN primary_card_id TEXT REFERENCES cards (id);
  `,
  `
  ALTER TABLE cards ADD COLUMN track_bill_paid INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE cards ADD COLUMN bill_paid_for TEXT;
  `,
  `
  CREATE TABLE gift_cards (
    id TEXT PRIMARY KEY NOT NULL, person_id TEXT NOT NULL REFERENCES people (id),
    brand TEXT NOT NULL, number TEXT, pin TEXT, balance_paise INTEGER, value_paise INTEGER,
    expiry_date TEXT, notes TEXT, used_up_at TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, archived_at TEXT);
  `,
  `ALTER TABLE accounts ADD COLUMN holder_name TEXT;`,
  // Customer IDs move to accounts: a bank's old one goes to Self's accounts there only.
  // banks.customer_id stays (SQLite can't drop it cheaply) but is cleared and no longer used.
  `
  ALTER TABLE accounts ADD COLUMN customer_id TEXT;
  UPDATE accounts SET customer_id = (
    SELECT b.customer_id FROM banks b WHERE b.id = accounts.bank_id AND b.customer_id != '')
  WHERE person_id = '${SELF_ID}';
  UPDATE banks SET customer_id = NULL;
  `,
  // Built-in banks (name locked, never deleted): those named exactly like a catalog bank.
  `
  ALTER TABLE banks ADD COLUMN builtin INTEGER NOT NULL DEFAULT 0;
  UPDATE banks SET builtin = 1 WHERE name IN (${BANK_CATALOG.map((b) => `'${b.name.replaceAll("'", "''")}'`).join(', ')});
  `,
  // Add-ons, linked or not: an add-on whose primary isn't in the vault has no primary_card_id.
  `
  ALTER TABLE cards ADD COLUMN is_addon INTEGER NOT NULL DEFAULT 0;
  UPDATE cards SET is_addon = 1 WHERE primary_card_id IS NOT NULL;
  `,
  // Every bill marked paid, not just the last one. cards.bill_paid_for stays, unused; its mark
  // moves here, timed by the card's last change (the best guess at when it was marked).
  `
  CREATE TABLE bill_payments (
    id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
    due_date TEXT NOT NULL, marked_at TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE UNIQUE INDEX bill_payments_card_due ON bill_payments (card_id, due_date);
  INSERT INTO bill_payments (id, card_id, due_date, marked_at, created_at, updated_at)
  SELECT ${UUID_V4}, id, bill_paid_for, updated_at, updated_at, updated_at
  FROM cards WHERE bill_paid_for IS NOT NULL AND bill_paid_for != '';
  `,
  GIFT_BRANDS_MIGRATION,
  HSBC_MIGRATION,
];

type MigratableDb = Pick<Db, 'getFirstAsync' | 'execAsync' | 'runAsync' | 'withTransactionAsync'>;

async function currentVersion(db: MigratableDb): Promise<number> {
  const hasMeta = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name='meta'");
  if (!hasMeta) return 0;
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key='schema_version'",
  );
  return Number(row?.value ?? 0);
}

/** `beforeUpgrade` runs before an existing vault is migrated: the caller takes a local backup. */
export async function migrate(
  db: MigratableDb,
  beforeUpgrade?: () => Promise<void>,
): Promise<void> {
  const from = await currentVersion(db);
  if (from >= MIGRATIONS.length) return;
  if (from > 0) await beforeUpgrade?.();
  await db.withTransactionAsync(async () => {
    for (const sql of MIGRATIONS.slice(from)) await db.execAsync(sql);
    await db.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)",
      String(MIGRATIONS.length),
    );
  });
}

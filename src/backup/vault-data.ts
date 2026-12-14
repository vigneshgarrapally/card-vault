import { randomUUID } from 'react-native-quick-crypto';
import { z } from 'zod';

import { isCatalogName } from '@/data/bank-catalog';
import { SELF_ID } from '@/data/people';
import { LINK_GIFT_BRANDS_SQL } from '@/db/gift-brand-sql';
import { adoptHsbc } from '@/db/hsbc-sql';
import { MIGRATIONS } from '@/db/migrate';
import type { Db, SqlValue } from '@/db/types';

import { BadBackupError } from './format';

/** Parents before children, so foreign keys hold as rows go in. */
const TABLES = [
  'people',
  'banks',
  'accounts',
  'cards',
  'gift_brands',
  'gift_cards',
  'bill_payments',
] as const;
type Table = (typeof TABLES)[number];

const row = z.record(z.string(), z.union([z.string(), z.number(), z.null()]));
const dumpSchema = z.object({
  schema: z.number().int().positive().max(MIGRATIONS.length),
  tables: z.object({
    people: z.array(row),
    banks: z.array(row),
    accounts: z.array(row),
    cards: z.array(row),
    // Backups from before schema 5 have no gift cards.
    gift_cards: z.array(row).default([]),
    // Backups from before schema 10 keep one paid mark per card, in cards.bill_paid_for.
    bill_payments: z.array(row).default([]),
    // Backups from before schema 11 have no brands: their gift cards link by name on restore.
    gift_brands: z.array(row).default([]),
  }),
  settings: z.array(row),
  recovery_key: z.string().nullable(),
});
type Row = z.infer<typeof row>;
export type VaultDump = z.infer<typeof dumpSchema>;

/** Every row of every table, archived ones included, as plain JSON. */
export async function dumpVault(db: Db): Promise<VaultDump> {
  const all = (sql: string) => db.getAllAsync<Row>(sql);
  // The copy taken just before an upgrade reads the old schema, where newer tables don't exist yet.
  const present = new Set(
    (await all("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => String(t.name)),
  );
  const rows = (table: (typeof TABLES)[number]) =>
    present.has(table) ? all(`SELECT * FROM ${table} ORDER BY id`) : Promise.resolve([]);
  const meta = await all(
    "SELECT key, value FROM meta WHERE key IN ('schema_version', 'recovery_key')",
  );
  const metaValue = (k: string) => meta.find((m) => m.key === k)?.value ?? null;
  return {
    schema: Number(metaValue('schema_version')),
    tables: {
      people: await rows('people'),
      banks: await rows('banks'),
      accounts: await rows('accounts'),
      cards: await rows('cards'),
      gift_cards: await rows('gift_cards'),
      bill_payments: await rows('bill_payments'),
      gift_brands: await rows('gift_brands'),
    },
    settings: await all('SELECT key, value FROM settings ORDER BY key'),
    recovery_key: metaValue('recovery_key') as string | null,
  };
}

/**
 * Backups from before schema 7 keep customer IDs on banks: move each to Self's accounts at that
 * bank and clear it, as migration 7 does on the phone.
 */
function moveCustomerIds(d: VaultDump): VaultDump {
  const ids = new Map(
    d.tables.banks.filter((b) => b.customer_id).map((b) => [b.id, b.customer_id]),
  );
  if (!ids.size) return d;
  const accounts = d.tables.accounts.map((a) =>
    a.person_id === SELF_ID && !a.customer_id
      ? { ...a, customer_id: ids.get(a.bank_id) ?? null }
      : a,
  );
  const banks = d.tables.banks.map((b) => ({ ...b, customer_id: null }));
  return { ...d, tables: { ...d.tables, banks, accounts } };
}

/** Backups from before schema 8 / 9 have no built-in / add-on flags: set them as those migrations do. */
const addFlags = (d: VaultDump): VaultDump => ({
  ...d,
  tables: {
    ...d.tables,
    banks: d.tables.banks.map((b) =>
      'builtin' in b ? b : { ...b, builtin: isCatalogName(b.name) ? 1 : 0 },
    ),
    cards: d.tables.cards.map((c) =>
      'is_addon' in c ? c : { ...c, is_addon: c.primary_card_id ? 1 : 0 },
    ),
  },
});

/** Backups from before schema 10: each card's bill_paid_for becomes a bill_payments row, as migration 10 does. */
function billPayments(d: VaultDump): VaultDump {
  if (d.schema >= 10) return d;
  const bill_payments = d.tables.cards.flatMap((c) => {
    const due = c.bill_paid_for;
    const at = String(c.updated_at);
    return typeof due === 'string' && due
      ? [
          {
            id: randomUUID(),
            card_id: String(c.id),
            due_date: due,
            marked_at: at,
            created_at: at,
            updated_at: at,
          },
        ]
      : [];
  });
  return { ...d, tables: { ...d.tables, bill_payments } };
}

export function parseDump(raw: unknown): VaultDump {
  const r = dumpSchema.safeParse(raw);
  if (!r.success) throw new BadBackupError('Not a backup this app can open');
  return hsbc(billPayments(addFlags(moveCustomerIds(r.data))));
}

/** Backups from before schema 12: a typed-in HSBC bank becomes the built-in one, as migration 12 does. */
const hsbc = (d: VaultDump): VaultDump =>
  d.schema >= 12 ? d : { ...d, tables: { ...d.tables, banks: adoptHsbc(d.tables.banks) } };

export const countDump = (d: VaultDump) => ({
  banks: d.tables.banks.length,
  cards: d.tables.cards.length,
  accounts: d.tables.accounts.length,
  gift_cards: d.tables.gift_cards.length,
});

const plural = (n: number, one: string) => `${String(n)} ${one}${n === 1 ? '' : 's'}`;

/** "4 banks, 8 cards, 3 accounts and 2 gift cards"; gift cards left out when there are none. */
export function countsText(c: ReturnType<typeof countDump>): string {
  const parts = [plural(c.banks, 'bank'), plural(c.cards, 'card'), plural(c.accounts, 'account')];
  if (c.gift_cards) parts.push(plural(c.gift_cards, 'gift card'));
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`;
}

async function columnsOf(db: Db, table: Table | 'settings'): Promise<Set<string>> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return new Set(cols.map((c) => c.name));
}

/** Column names come from the file, so each must be a real column of the table. */
function insertSql(table: Table | 'settings', r: Row, allowed: Set<string>, merge: boolean) {
  const cols = Object.keys(r);
  if (!cols.length || cols.some((c) => !allowed.has(c))) throw new BadBackupError('Bad columns');
  const values: SqlValue[] = Object.values(r);
  const base = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  if (!merge) return { sql: base, values };
  if (table === 'settings') return { sql: `${base} ON CONFLICT(key) DO NOTHING`, values };
  // A mark is never edited, and the phone may hold the same bill under another id: keep either.
  if (table === 'bill_payments') return { sql: `${base} ON CONFLICT DO NOTHING`, values };
  const set = cols.map((c) => `${c} = excluded.${c}`).join(', ');
  return {
    sql: `${base} ON CONFLICT(id) DO UPDATE SET ${set} WHERE excluded.updated_at > ${table}.updated_at`,
    values,
  };
}

/**
 * Replace: the phone's rows go, the backup's come in. Merge: matched by id, newer updated_at wins;
 * the phone's settings stay. One transaction: any failure leaves the phone as it was.
 * The phone keeps its own keys and recovery key either way.
 */
export async function applyDump(db: Db, dump: VaultDump, mode: 'replace' | 'merge'): Promise<void> {
  const merge = mode === 'merge';
  await db.withTransactionAsync(async () => {
    // Add-on cards point at other cards: check foreign keys once, at commit.
    await db.execAsync('PRAGMA defer_foreign_keys = ON;');
    if (!merge) {
      for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
      await db.runAsync('DELETE FROM settings');
    }
    for (const t of [...TABLES, 'settings'] as const) {
      const allowed = await columnsOf(db, t);
      const rows = t === 'settings' ? dump.settings : dump.tables[t];
      for (const r of rows) {
        const { sql, values } = insertSql(t, r, allowed, merge);
        await db.runAsync(sql, ...values);
      }
    }
    await db.execAsync(LINK_GIFT_BRANDS_SQL);
  });
}

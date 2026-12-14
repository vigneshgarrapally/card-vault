import { randomUUID } from 'react-native-quick-crypto';

import type { Db, SqlValue } from '@/db/types';

type Table = 'people' | 'banks' | 'accounts' | 'cards' | 'gift_cards' | 'gift_brands';

/** Blocked delete of a person or bank that cards or accounts still point to. */
export class InUseError extends Error {
  override name = 'InUseError';
}

/** Insert (no id) or update one row. Column names come from code, never from input. */
export async function upsert(
  db: Db,
  table: Table,
  id: string | undefined,
  fields: Record<string, SqlValue>,
): Promise<string> {
  const now = new Date().toISOString();
  const cols = Object.keys(fields);
  const values = Object.values(fields);
  if (id) {
    await db.runAsync(
      `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
      ...values,
      now,
      id,
    );
    return id;
  }
  const newId = randomUUID();
  await db.runAsync(
    `INSERT INTO ${table} (id, ${cols.join(', ')}, created_at, updated_at)
     VALUES (?, ${cols.map(() => '?').join(', ')}, ?, ?)`,
    newId,
    ...values,
    now,
    now,
  );
  return newId;
}

/** Archive (hide) a row, or restore it with `when` = null. */
export async function archive(
  db: Db,
  table: 'accounts' | 'cards',
  id: string,
  when: string | null = new Date().toISOString(),
): Promise<void> {
  await db.runAsync(
    `UPDATE ${table} SET archived_at = ?, updated_at = ? WHERE id = ?`,
    when,
    new Date().toISOString(),
    id,
  );
}

/** Cards, accounts and gift cards (archived ones too) that belong to this person. */
export async function usageCount(db: Db, personId: string) {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM cards WHERE person_id = ?) +
            (SELECT COUNT(*) FROM accounts WHERE person_id = ?) +
            (SELECT COUNT(*) FROM gift_cards WHERE person_id = ?) AS n`,
    personId,
    personId,
    personId,
  );
  return row?.n ?? 0;
}

export const inUseMessage = (name: string, n: number) =>
  `${name} can’t be removed: ${String(n)} ${n === 1 ? 'card, account or gift card uses' : 'cards, accounts or gift cards use'} it, archived ones included.`;

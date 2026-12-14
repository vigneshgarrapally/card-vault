import type { Db } from '@/db/types';

import { InUseError, inUseMessage, upsert, usageCount } from './store';

/** Fixed id, so Self is the same person in every vault and in backups merged across phones. */
export const SELF_ID = '00000000-0000-4000-8000-000000000001';

export interface Person {
  id: string;
  name: string;
  is_self: number;
  sort_order: number;
}

export const listPeople = (db: Db) =>
  db.getAllAsync<Person>('SELECT id, name, is_self, sort_order FROM people ORDER BY sort_order');

/** People with how many active (not archived) accounts, cards and gift cards each owns. */
export const listPeopleWithCounts = (db: Db) =>
  db.getAllAsync<Person & { accounts: number; cards: number; gifts: number }>(
    `SELECT p.id, p.name, p.is_self, p.sort_order,
       (SELECT COUNT(*) FROM accounts a WHERE a.person_id = p.id AND a.archived_at IS NULL) AS accounts,
       (SELECT COUNT(*) FROM cards c WHERE c.person_id = p.id AND c.archived_at IS NULL) AS cards,
       (SELECT COUNT(*) FROM gift_cards g WHERE g.person_id = p.id AND g.archived_at IS NULL) AS gifts
     FROM people p ORDER BY p.sort_order`,
  );

export async function addPerson(db: Db, name: string): Promise<string> {
  const row = await db.getFirstAsync<{ next: number }>(
    'SELECT MAX(sort_order) + 1 AS next FROM people',
  );
  return upsert(db, 'people', undefined, { name: name.trim(), sort_order: row?.next ?? 1 });
}

export async function renamePerson(db: Db, id: string, name: string): Promise<void> {
  if (id === SELF_ID) throw new Error('Self cannot be renamed');
  await upsert(db, 'people', id, { name: name.trim() });
}

export async function deletePerson(db: Db, id: string): Promise<void> {
  if (id === SELF_ID) throw new Error('Self cannot be deleted');
  const n = await usageCount(db, id);
  if (n > 0) {
    const p = await db.getFirstAsync<{ name: string }>('SELECT name FROM people WHERE id = ?', id);
    throw new InUseError(inUseMessage(p?.name ?? 'This person', n));
  }
  await db.runAsync('DELETE FROM people WHERE id = ?', id);
}

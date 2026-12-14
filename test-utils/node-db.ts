import { DatabaseSync } from 'node:sqlite';

import { migrate } from '@/db/migrate';
import type { Db, SqlValue } from '@/db/types';

/** An in-memory SQLite database with the app's Db interface (no SQLCipher; the SQL is the same). */
export function nodeDb(): Db {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  return {
    getAllAsync: <T>(sql: string, ...p: SqlValue[]) =>
      Promise.resolve(raw.prepare(sql).all(...p) as T[]),
    getFirstAsync: <T>(sql: string, ...p: SqlValue[]) =>
      Promise.resolve((raw.prepare(sql).get(...p) ?? null) as T | null),
    runAsync: (sql: string, ...p: SqlValue[]) => Promise.resolve(raw.prepare(sql).run(...p)),
    execAsync: (sql: string) => {
      raw.exec(sql);
      return Promise.resolve();
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    closeAsync: () => {
      raw.close();
      return Promise.resolve();
    },
  };
}

/** A migrated, empty vault database. */
export async function vaultDb(): Promise<Db> {
  const db = nodeDb();
  await migrate(db);
  return db;
}

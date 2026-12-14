import type { Buffer } from 'react-native-quick-crypto';

import type { Db, SqlValue } from '@/db/types';

import { writeLocalCopy } from './backup-files';

const DELAY_MS = 10_000;

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: (() => Promise<void>) | null = null;

async function writeNow(): Promise<void> {
  const write = pending;
  timer = null;
  pending = null;
  // allSettled: a missed copy must not break the app; the next change tries again.
  await write?.();
}

function schedule(db: Db, dek: Buffer, afterChange?: (db: Db) => Promise<void>): void {
  if (timer) clearTimeout(timer);
  pending = async () => {
    await Promise.allSettled([writeLocalCopy(db, dek), afterChange?.(db)]);
  };
  timer = setTimeout(() => void writeNow(), DELAY_MS);
}

/**
 * Wrap the open database so every write saves a local copy (and runs `afterChange`, e.g.
 * rescheduling reminders) 10 s after the last change. Every app write goes through runAsync.
 */
export function startAutoBackup(db: Db, dek: Buffer, afterChange?: (db: Db) => Promise<void>): Db {
  return {
    getAllAsync: (sql, ...p) => db.getAllAsync(sql, ...p),
    getFirstAsync: (sql, ...p) => db.getFirstAsync(sql, ...p),
    async runAsync(sql: string, ...p: SqlValue[]) {
      const r = await db.runAsync(sql, ...p);
      schedule(db, dek, afterChange);
      return r;
    },
    execAsync: (sql) => db.execAsync(sql),
    withTransactionAsync: (fn) => db.withTransactionAsync(fn),
    closeAsync: () => db.closeAsync(),
  };
}

/** On lock: write a pending copy now, while the database is still open. */
export async function stopAutoBackup(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    await writeNow();
  }
}

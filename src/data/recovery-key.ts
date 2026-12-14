import type { Db } from '@/db/types';

/** Kept inside the encrypted DB at setup, so Settings can show it again after a fresh check. */
export async function readRecoveryKey(db: Db): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'recovery_key'",
  );
  return row?.value ?? null;
}

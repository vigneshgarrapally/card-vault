import { z } from 'zod';

import type { Db } from '@/db/types';
import { APPEARANCES } from '@/ui/theme';

/**
 * Settings kept in the encrypted settings table (key → JSON value). Keys not listed here (e.g. the
 * old remindBills / remindExpiry switches, removed 12 Dec) are left in the table and ignored.
 */
const schemas = {
  lockDelayMs: z.union([z.literal(0), z.literal(30_000), z.literal(60_000), z.literal(300_000)]),
  hideScreens: z.boolean(),
  appearance: z.enum(APPEARANCES),
};
export type Prefs = { [K in keyof typeof schemas]: z.infer<(typeof schemas)[K]> };

export const DEFAULT_PREFS: Prefs = {
  lockDelayMs: 60_000,
  hideScreens: true,
  appearance: 'dark',
};

const parse = (key: keyof Prefs, raw: string): unknown => {
  try {
    const r = schemas[key].safeParse(JSON.parse(raw));
    return r.success ? r.data : DEFAULT_PREFS[key];
  } catch {
    return DEFAULT_PREFS[key];
  }
};

export async function readPrefs(db: Db): Promise<Prefs> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings',
  );
  const prefs: Record<string, unknown> = { ...DEFAULT_PREFS };
  for (const { key, value } of rows) {
    if (key in schemas) prefs[key] = parse(key as keyof Prefs, value);
  }
  return prefs as Prefs;
}

export async function savePref<K extends keyof Prefs>(db: Db, key: K, value: Prefs[K]) {
  await db.runAsync(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
    key,
    JSON.stringify(value),
  );
}

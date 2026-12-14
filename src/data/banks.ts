import type { Db } from '@/db/types';

import { upsert } from './store';

export interface Bank {
  id: string;
  name: string;
  short_code: string;
  color: string;
  helpline: string | null;
  /** 1: from the built-in list (name locked, never deleted); 0: one the owner made. */
  builtin: number;
}

export interface BankFields {
  name: string;
  helpline: string | null;
}

// Tile colours from the design canvas.
const COLORS = ['#2B4C7E', '#8A2D3C', '#1F6F78', '#7A2E3B', '#6B3A7A', '#4A5A2B', '#7A5A1F'];

const shortCode = (name: string) =>
  (name.trim().split(/\s+/)[0] ?? '').toUpperCase().slice(0, 5) || '?';

export const listBanks = (db: Db) =>
  db.getAllAsync<Bank>(
    'SELECT id, name, short_code, color, helpline, builtin FROM banks ORDER BY name COLLATE NOCASE',
  );

/**
 * `look` (built-in banks) sets the tile code and colour and marks the bank built-in; otherwise
 * they're derived. A built-in bank's name can't change (it picks the look).
 */
export async function saveBank(
  db: Db,
  f: BankFields,
  id?: string,
  look?: { short_code: string; color: string },
): Promise<string> {
  const fields = {
    name: f.name.trim(),
    short_code: look?.short_code ?? shortCode(f.name),
    helpline: f.helpline,
  };
  if (id) {
    const old = await db.getFirstAsync<{ name: string; short_code: string; builtin: number }>(
      'SELECT name, short_code, builtin FROM banks WHERE id = ?',
      id,
    );
    if (old?.builtin) fields.name = old.name;
    // Same name: keep the tile code (a built-in bank's "SBI" would otherwise become "STATE").
    if (old?.name === fields.name) fields.short_code = old.short_code;
    return upsert(db, 'banks', id, fields);
  }
  const n = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM banks');
  return upsert(db, 'banks', undefined, {
    ...fields,
    builtin: look ? 1 : 0,
    color: look?.color ?? COLORS[(n?.n ?? 0) % COLORS.length] ?? '#2B4C7E',
  });
}

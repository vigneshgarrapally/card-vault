import type { Db, SqlValue } from '@/db/types';

import { ensureBuiltinBrand } from './gift-brands';
import { upsert } from './store';

export interface GiftCardFields {
  person_id: string;
  brand_id: string;
  number: string | null;
  /** Secret. A string saves it, null removes it, undefined keeps what is saved. */
  pin?: string | null;
  balance_paise: number;
  value_paise: number | null;
  /** YYYY-MM-DD; null = never expires. */
  expiry_date: string | null;
  notes: string | null;
}

/** A gift card without its PIN, with its owner's name. */
export interface GiftCard {
  id: string;
  person_id: string;
  owner: string;
  /** The brand's name. */
  brand: string;
  brand_id: string;
  /** The brand's category key; null = Other. */
  brand_category: string | null;
  number: string | null;
  has_pin: number;
  balance_paise: number;
  value_paise: number | null;
  expiry_date: string | null;
  notes: string | null;
  used_up_at: string | null;
  archived_at: string | null;
  created_at: string;
}

const SELECT = `SELECT g.id, g.person_id, p.name AS owner, g.brand, g.brand_id,
  b.category AS brand_category, g.number,
  (g.pin IS NOT NULL) AS has_pin, g.balance_paise, g.value_paise, g.expiry_date, g.notes,
  g.used_up_at, g.archived_at, g.created_at
  FROM gift_cards g JOIN people p ON p.id = g.person_id
  LEFT JOIN gift_brands b ON b.id = g.brand_id`;

/** Active gift cards, expiring first; no expiry last. */
export const listGiftCards = (db: Db) =>
  db.getAllAsync<GiftCard>(
    `${SELECT} WHERE g.archived_at IS NULL
     ORDER BY g.expiry_date IS NULL, g.expiry_date, g.brand`,
  );

export const listArchivedGiftCards = (db: Db) =>
  db.getAllAsync<GiftCard>(`${SELECT} WHERE g.archived_at IS NOT NULL ORDER BY g.archived_at DESC`);

export const getGiftCard = (db: Db, id: string) =>
  db.getFirstAsync<GiftCard>(`${SELECT} WHERE g.id = ?`, id);

/** Call only after a fresh fingerprint or password check. */
export async function getGiftPin(db: Db, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ pin: string | null }>(
    'SELECT pin FROM gift_cards WHERE id = ?',
    id,
  );
  return row?.pin ?? null;
}

/** Saves the brand's name in gift_cards.brand too (see SYNC_GIFT_BRAND_NAMES_SQL). */
export async function saveGiftCard(db: Db, f: GiftCardFields, id?: string): Promise<string> {
  await ensureBuiltinBrand(db, f.brand_id);
  const brand = await db.getFirstAsync<{ name: string }>(
    'SELECT name FROM gift_brands WHERE id = ?',
    f.brand_id,
  );
  if (!brand) throw new Error('Unknown brand');
  const { pin, ...rest } = f;
  const fields: Record<string, SqlValue> = { ...rest, brand: brand.name };
  if (pin !== undefined || !id) fields.pin = pin ?? null;
  return upsert(db, 'gift_cards', id, fields);
}

export const setGiftBalance = (db: Db, id: string, paise: number) =>
  upsert(db, 'gift_cards', id, { balance_paise: paise });

/** Used up: it moves to Archived (and out of reminders). */
export async function markGiftUsedUp(db: Db, id: string): Promise<void> {
  const now = new Date().toISOString();
  await upsert(db, 'gift_cards', id, { used_up_at: now, archived_at: now });
}

export async function restoreGiftCard(db: Db, id: string): Promise<void> {
  await upsert(db, 'gift_cards', id, { used_up_at: null, archived_at: null });
}

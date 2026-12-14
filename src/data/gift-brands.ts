import { SYNC_GIFT_BRAND_NAMES_SQL } from '@/db/gift-brand-sql';
import type { Db } from '@/db/types';

import {
  brandCode,
  builtinBrandId,
  catalogBrand,
  categoryOf,
  GIFT_BRAND_CATALOG,
  GIFT_CATEGORIES,
} from './gift-brand-catalog';
import { InUseError, upsert } from './store';

/** A brand in the vault (built-in ones only once used), with how many gift cards use it. */
export interface GiftBrand {
  id: string;
  name: string;
  /** A category key; null = Other. */
  category: string | null;
  builtin: number;
  /** Active gift cards. */
  cards: number;
  /** Archived ones too (deleting is blocked while any). */
  total: number;
  /** created_at of its newest gift card; null when none. */
  last_used: string | null;
}

export const listGiftBrands = (db: Db) =>
  db.getAllAsync<GiftBrand>(
    `SELECT b.id, b.name, b.category, b.builtin,
       COUNT(g.id) - COUNT(g.archived_at) AS cards, COUNT(g.id) AS total,
       MAX(g.created_at) AS last_used
     FROM gift_brands b LEFT JOIN gift_cards g ON g.brand_id = b.id
     GROUP BY b.id ORDER BY b.name COLLATE NOCASE`,
  );

/** A built-in brand's row is written the first time a gift card uses it. */
export async function ensureBuiltinBrand(db: Db, id: string): Promise<void> {
  const entry = GIFT_BRAND_CATALOG.find((b) => builtinBrandId(b.name) === id);
  if (!entry) return;
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO gift_brands (id, name, category, builtin, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`,
    id,
    entry.name,
    entry.category,
    now,
    now,
  );
}

const findByName = (db: Db, name: string) =>
  db.getFirstAsync<{ id: string; name: string }>(
    'SELECT id, name FROM gift_brands WHERE lower(name) = lower(?) ORDER BY builtin DESC',
    name.trim(),
  );

/** A typed name → a brand id: the built-in brand, a brand of that name, or a new custom one. */
export async function brandIdFor(
  db: Db,
  name: string,
  category: string | null = null,
): Promise<string> {
  const built = catalogBrand(name);
  if (built) {
    const id = builtinBrandId(built.name);
    await ensureBuiltinBrand(db, id);
    return id;
  }
  const existing = await findByName(db, name);
  if (existing) return existing.id;
  return upsert(db, 'gift_brands', undefined, { name: name.trim(), category, builtin: 0 });
}

/** A custom brand's name or category can't be saved: the message says why. */
class BrandNameError extends Error {
  override name = 'BrandNameError';
}

/**
 * Add (no id) or edit a custom brand. Adding a built-in name gives the built-in brand. Renames
 * reach every gift card of the brand.
 */
export async function saveCustomBrand(
  db: Db,
  f: { name: string; category: string | null },
  id?: string,
): Promise<string> {
  const name = f.name.trim();
  const category = f.category === 'other' ? null : f.category;
  if (id) {
    const row = await db.getFirstAsync<{ builtin: number }>(
      'SELECT builtin FROM gift_brands WHERE id = ?',
      id,
    );
    if (!row || row.builtin) throw new BrandNameError('Built-in brands keep their name.');
  }
  if (!name) throw new BrandNameError('Add the brand’s name.');
  if (!id) return brandIdFor(db, name, category);
  const built = catalogBrand(name);
  if (built) throw new BrandNameError(`${built.name} is in the built-in list: pick it there.`);
  const other = await findByName(db, name);
  if (other && other.id !== id) {
    throw new BrandNameError(`You already have a brand named ${other.name}.`);
  }
  await upsert(db, 'gift_brands', id, { name, category });
  await db.execAsync(SYNC_GIFT_BRAND_NAMES_SQL);
  return id;
}

/** Custom brands only, and only while no gift card (archived ones included) uses them. */
export async function deleteGiftBrand(db: Db, id: string): Promise<void> {
  const brand = (await listGiftBrands(db)).find((b) => b.id === id);
  if (!brand || brand.builtin) throw new BrandNameError('Built-in brands can’t be deleted.');
  if (brand.total) {
    const one = brand.total === 1;
    throw new InUseError(
      `${brand.name} can’t be deleted: ${String(brand.total)} gift ${one ? 'card uses' : 'cards use'} it, archived ones included. Move or delete ${one ? 'it' : 'them'} first.`,
    );
  }
  await db.runAsync('DELETE FROM gift_brands WHERE id = ?', id);
}

/** "6 in use · 1 custom" (Profile). */
export function brandsSummary(brands: readonly GiftBrand[]) {
  if (!brands.length) return 'None yet';
  const used = brands.filter((b) => b.total).length;
  const custom = brands.filter((b) => !b.builtin).length;
  return `${String(used)} in use · ${String(custom)} custom`;
}

export interface BrandOption {
  id: string;
  name: string;
  code: string;
  color: string;
  category: string;
  /** Active gift cards of this brand. */
  cards: number;
}

/** Every built-in brand, then your custom ones. */
export function brandOptions(brands: readonly GiftBrand[]): BrandOption[] {
  const cards = new Map(brands.map((b) => [b.id, b.cards]));
  const option = (id: string, name: string, category: string | null): BrandOption => {
    const cat = categoryOf(category);
    return {
      id,
      name,
      code: brandCode(name),
      color: cat.color,
      category: cat.key,
      cards: cards.get(id) ?? 0,
    };
  };
  return [
    ...GIFT_BRAND_CATALOG.map((b) => option(builtinBrandId(b.name), b.name, b.category)),
    ...brands.filter((b) => !b.builtin).map((b) => option(b.id, b.name, b.category)),
  ];
}

/** How many brands Recent shows. */
const RECENT = 5;

/** The picker: Recent (brands you used, newest first; not while searching), then each category. */
export function pickerSections(
  options: readonly BrandOption[],
  brands: readonly GiftBrand[],
  query: string,
): { title: string; options: BrandOption[] }[] {
  const q = query.trim().toLowerCase();
  const shown = options.filter((o) => o.name.toLowerCase().includes(q));
  const byId = new Map(options.map((o) => [o.id, o]));
  const recent = q
    ? []
    : brands
        .filter((b) => b.last_used)
        .sort((a, b) => String(b.last_used).localeCompare(String(a.last_used)))
        .slice(0, RECENT)
        .flatMap((b) => byId.get(b.id) ?? []);
  return [
    { title: 'Recent', options: recent },
    ...GIFT_CATEGORIES.map((c) => ({
      title: c.label,
      options: shown.filter((o) => o.category === c.key),
    })),
  ].filter((s) => s.options.length);
}

import { builtinBrandId, GIFT_BRAND_CATALOG } from '@/data/gift-brand-catalog';

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
// A UUID v4 from SQLite's own random bytes.
const UUID = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;
const CATALOG = GIFT_BRAND_CATALOG.map(
  (b) => `(${q(builtinBrandId(b.name))}, ${q(b.name)}, ${q(b.category)})`,
).join(',\n    ');
const SAME_NAME = 'lower(b.name) = lower(trim(g.brand))';

/** gift_cards.brand always holds its brand's name (reminders and old readers use the text). */
export const SYNC_GIFT_BRAND_NAMES_SQL = `
  UPDATE gift_cards AS g SET brand = b.name FROM gift_brands b
  WHERE b.id = g.brand_id AND g.brand != b.name;`;

/**
 * Gift cards without a brand_id (old vaults, old backups) link by name, any case: to a built-in
 * brand when it's in the catalog, else to a brand with that name, else to a new custom brand.
 */
export const LINK_GIFT_BRANDS_SQL = `
  INSERT OR IGNORE INTO gift_brands (id, name, category, builtin, created_at, updated_at)
  SELECT c.column1, c.column2, c.column3, 1, ${NOW}, ${NOW} FROM (VALUES
    ${CATALOG}) c
  WHERE EXISTS (SELECT 1 FROM gift_cards g
    WHERE g.brand_id IS NULL AND lower(trim(g.brand)) = lower(c.column2));
  INSERT INTO gift_brands (id, name, category, builtin, created_at, updated_at)
  SELECT ${UUID}, trim(g.brand), NULL, 0, ${NOW}, ${NOW} FROM gift_cards g
  WHERE g.brand_id IS NULL AND NOT EXISTS (SELECT 1 FROM gift_brands b WHERE ${SAME_NAME})
  GROUP BY lower(trim(g.brand));
  UPDATE gift_cards AS g SET brand_id = (
    SELECT b.id FROM gift_brands b WHERE ${SAME_NAME} ORDER BY b.builtin DESC, b.created_at LIMIT 1)
  WHERE g.brand_id IS NULL;
  ${SYNC_GIFT_BRAND_NAMES_SQL}`;

/** Migration 11: the brand list, and every gift card linked to a brand. */
export const GIFT_BRANDS_MIGRATION = `
  CREATE TABLE gift_brands (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, category TEXT,
    builtin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  ALTER TABLE gift_cards ADD COLUMN brand_id TEXT REFERENCES gift_brands (id);
  ${LINK_GIFT_BRANDS_SQL}`;

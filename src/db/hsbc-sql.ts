import { BANK_CATALOG, HSBC_SQL_NAMES, isHsbcName } from '@/data/bank-catalog';

const HSBC = BANK_CATALOG.find((b) => b.name === 'HSBC');
if (!HSBC) throw new Error('HSBC missing from the bank catalog');
const { short_code: CODE, color: COLOR } = HSBC;

/**
 * Migration 12: HSBC became built-in, so the oldest typed-in HSBC bank ("HSBC Bank", "hsbc"…)
 * becomes it (same id, so its cards and accounts stay). Any other match stays custom.
 */
export const HSBC_MIGRATION = `
  UPDATE banks SET name = 'HSBC', short_code = '${CODE}', color = '${COLOR}', builtin = 1
  WHERE id = (SELECT id FROM banks WHERE builtin = 0 AND lower(trim(name)) IN (${HSBC_SQL_NAMES})
    ORDER BY created_at, id LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM banks WHERE builtin = 1 AND name = 'HSBC');`;

type Row = Record<string, string | number | null>;

/** The same rule for the banks of a backup made before schema 12. */
export function adoptHsbc(banks: Row[]): Row[] {
  if (banks.some((b) => b.builtin === 1 && b.name === 'HSBC')) return banks;
  const oldest = banks
    .filter((b) => b.builtin !== 1 && isHsbcName(b.name))
    .sort(
      (a, b) =>
        String(a.created_at).localeCompare(String(b.created_at)) ||
        String(a.id).localeCompare(String(b.id)),
    )[0];
  if (!oldest) return banks;
  return banks.map((b) =>
    b === oldest ? { ...b, name: 'HSBC', short_code: CODE, color: COLOR, builtin: 1 } : b,
  );
}

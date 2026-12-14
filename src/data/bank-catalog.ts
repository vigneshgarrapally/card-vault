import type { Db } from '@/db/types';

import { listBanks, saveBank, type Bank, type BankFields } from './banks';

interface CatalogBank {
  name: string;
  short_code: string;
  color: string;
}

/**
 * Built-in banks for the picker, largest first. Names, tile codes and colours only: no
 * helplines (fake "customer care" numbers are a common scam, and these can't be checked offline).
 */
export const BANK_CATALOG: readonly CatalogBank[] = [
  { name: 'State Bank of India', short_code: 'SBI', color: '#1F5F8B' },
  { name: 'HDFC Bank', short_code: 'HDFC', color: '#2B4C7E' },
  { name: 'ICICI Bank', short_code: 'ICICI', color: '#8A3B2B' },
  { name: 'Axis Bank', short_code: 'AXIS', color: '#7A2E3B' },
  { name: 'Kotak Mahindra Bank', short_code: 'KOTAK', color: '#8A2D3C' },
  { name: 'Punjab National Bank', short_code: 'PNB', color: '#6B3A7A' },
  { name: 'Bank of Baroda', short_code: 'BOB', color: '#8A4A1F' },
  { name: 'Canara Bank', short_code: 'CNRB', color: '#1F6F78' },
  { name: 'Union Bank of India', short_code: 'UBI', color: '#2E4A7A' },
  { name: 'Bank of India', short_code: 'BOI', color: '#6A4A1F' },
  { name: 'Indian Bank', short_code: 'IB', color: '#2B5A7E' },
  { name: 'IndusInd Bank', short_code: 'INDUS', color: '#5A2E3B' },
  { name: 'IDFC FIRST Bank', short_code: 'IDFC', color: '#7A2A3A' },
  { name: 'Yes Bank', short_code: 'YES', color: '#24507A' },
  { name: 'Central Bank of India', short_code: 'CBI', color: '#5A3A7A' },
  { name: 'Indian Overseas Bank', short_code: 'IOB', color: '#2B4A6E' },
  { name: 'Federal Bank', short_code: 'FED', color: '#4A5A2B' },
  { name: 'UCO Bank', short_code: 'UCO', color: '#3A5A8A' },
  { name: 'IDBI Bank', short_code: 'IDBI', color: '#2E6A5A' },
  { name: 'AU Small Finance Bank', short_code: 'AU', color: '#7A5A1F' },
  { name: 'HSBC', short_code: 'HSBC', color: '#7A2A2A' },
];

/** Names people type for HSBC (any case, trimmed); they all mean the built-in HSBC. */
const HSBC_ALIASES = ['hsbc', 'hsbc bank', 'hsbc india'];
export const isHsbcName = (name: unknown) =>
  typeof name === 'string' && HSBC_ALIASES.includes(name.trim().toLowerCase());
export const HSBC_SQL_NAMES = HSBC_ALIASES.map((a) => `'${a}'`).join(', ');

const PREFIX = 'catalog:';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export interface BankChoice {
  /** A bank id, or "catalog:<name>" for a built-in bank not yet yours. */
  value: string;
  label: string;
  short_code: string;
  color: string;
  mine: boolean;
}

/** Picker options: your banks, then built-in ones you don't have yet. */
export function bankOptions(banks: Bank[]): BankChoice[] {
  return [
    ...banks.map((b) => ({
      value: b.id,
      label: b.name,
      short_code: b.short_code,
      color: b.color,
      mine: true,
    })),
    ...BANK_CATALOG.filter((c) => !banks.some((b) => same(b.name, c.name))).map((c) => ({
      value: `${PREFIX}${c.name}`,
      label: c.name,
      short_code: c.short_code,
      color: c.color,
      mine: false,
    })),
  ];
}

/** A picked value → a real bank id, creating a built-in bank on first use (at save, so no stray rows). */
export async function resolveBankId(db: Db, value: string): Promise<string> {
  if (!value.startsWith(PREFIX)) return value;
  const name = value.slice(PREFIX.length);
  const entry = BANK_CATALOG.find((c) => c.name === name);
  if (!entry) throw new Error('Unknown bank');
  const existing = (await listBanks(db)).find((b) => same(b.name, name));
  if (existing) return existing.id;
  return saveBank(db, { name, helpline: null }, undefined, entry);
}

/**
 * "Add a bank" (Profile or the bank picker): a built-in name gives the built-in bank (the one
 * already saved, or a new one with its look), never a custom copy of it. A typed helpline is kept.
 */
export async function addBank(db: Db, f: BankFields): Promise<string> {
  const entry =
    BANK_CATALOG.find((c) => same(c.name, f.name)) ??
    (isHsbcName(f.name) ? BANK_CATALOG.find((c) => c.name === 'HSBC') : undefined);
  if (!entry) return saveBank(db, f);
  const id = await resolveBankId(db, `${PREFIX}${entry.name}`);
  if (f.helpline) await saveBank(db, { name: entry.name, helpline: f.helpline }, id);
  return id;
}

/** The exact built-in name rule of migration 8 (backups made before it carry no flag). */
export const isCatalogName = (name: unknown) => BANK_CATALOG.some((c) => c.name === name);

import type { Db, SqlValue } from '@/db/types';

import { paidDuesSql } from './bill';
import { archive, InUseError, upsert } from './store';
import { cardNetwork, type Network } from './validation';

export type CardKind = 'credit' | 'debit';

export interface CardFields {
  kind: CardKind;
  bank_id: string;
  person_id: string;
  name: string;
  nickname: string | null;
  number: string;
  expiry_month: number;
  expiry_year: number;
  name_on_card: string | null;
  /** Secret. A string saves it, null removes it, undefined keeps what is saved. */
  cvv?: string | null;
  notes: string | null;
  statement_day: number | null;
  due_day: number | null;
  credit_limit_paise: number | null;
  remind_days_before: number | null;
  linked_account_id: string | null;
  /** Picked by the user; null = from the number. */
  network: Network | null;
  variant: string | null;
  /** Set = an add-on of that credit card, sharing its bill. */
  primary_card_id: string | null;
  /** An add-on credit card; with no primary_card_id its primary isn't in the vault (no bill). */
  is_addon: boolean;
  /** Primary credit cards only: show Mark paid and stop a paid bill's reminders. */
  track_bill_paid: boolean;
}

interface CardBase {
  id: string;
  bank_id: string;
  person_id: string;
  kind: CardKind;
  name: string;
  nickname: string | null;
  last4: string;
  network: Network;
  expiry_month: number;
  expiry_year: number;
  due_day: number | null;
  linked_account_id: string | null;
  primary_card_id: string | null;
  /** 1 for every add-on, linked (primary_card_id set) or not. */
  is_addon: number;
  variant: string | null;
  has_cvv: number;
  archived_at: string | null;
  track_bill_paid: number;
  /** Every due date marked paid, comma-separated (see bill.ts). */
  paid_dues: string | null;
  created_at: string;
}

/** What the wallet list needs. */
export type CardSummary = CardBase;

/** The card screen: everything but the secrets (CVV, notes). */
export interface Card extends CardBase {
  number: string;
  name_on_card: string | null;
  has_notes: number;
  statement_day: number | null;
  credit_limit_paise: number | null;
  remind_days_before: number | null;
}

const BASE = `id, bank_id, person_id, kind, name, nickname, last4, network, expiry_month,
  expiry_year, due_day, linked_account_id, primary_card_id, is_addon, variant,
  (cvv IS NOT NULL) AS has_cvv, archived_at, track_bill_paid, created_at, ${paidDuesSql('cards.id')}`;

export const listCards = (db: Db) =>
  db.getAllAsync<CardSummary>(`SELECT ${BASE} FROM cards WHERE archived_at IS NULL`);

export const listArchivedCards = (db: Db) =>
  db.getAllAsync<CardSummary>(
    `SELECT ${BASE} FROM cards WHERE archived_at IS NOT NULL ORDER BY archived_at DESC`,
  );

/** Add-on cards in use that share this card's bill. */
export const listAddons = (db: Db, primaryId: string) =>
  db.getAllAsync<CardSummary>(
    `SELECT ${BASE} FROM cards WHERE primary_card_id = ? AND archived_at IS NULL`,
    primaryId,
  );

export const getCard = (db: Db, id: string) =>
  db.getFirstAsync<Card>(
    `SELECT ${BASE}, number, name_on_card, (notes IS NOT NULL AND notes != '') AS has_notes,
       statement_day, credit_limit_paise,
       remind_days_before FROM cards WHERE id = ?`,
    id,
  );

/** Card notes are secret: call only after a fresh fingerprint or password check. */
export async function getCardNotes(db: Db, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ notes: string | null }>(
    'SELECT notes FROM cards WHERE id = ?',
    id,
  );
  return row?.notes ?? null;
}

/** Call only after a fresh fingerprint or password check. */
export async function getCardCvv(db: Db, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ cvv: string | null }>(
    'SELECT cvv FROM cards WHERE id = ?',
    id,
  );
  return row?.cvv ?? null;
}

export function saveCard(db: Db, f: CardFields, id?: string): Promise<string> {
  const credit = f.kind === 'credit';
  const addon = credit && (f.is_addon || f.primary_card_id !== null);
  const ownBill = credit && !addon;
  const fields: Record<string, SqlValue> = {
    kind: f.kind,
    bank_id: f.bank_id,
    person_id: f.person_id,
    name: f.name,
    nickname: f.nickname,
    number: f.number,
    last4: f.number.slice(-4),
    network: f.network ?? cardNetwork(f.number),
    variant: f.variant,
    primary_card_id: addon ? f.primary_card_id : null,
    is_addon: addon ? 1 : 0,
    expiry_month: f.expiry_month,
    expiry_year: f.expiry_year,
    name_on_card: f.name_on_card,
    notes: f.notes,
    statement_day: ownBill ? f.statement_day : null,
    due_day: ownBill ? f.due_day : null,
    credit_limit_paise: ownBill ? f.credit_limit_paise : null,
    remind_days_before: ownBill ? f.remind_days_before : null,
    track_bill_paid: ownBill && f.track_bill_paid ? 1 : 0,
    linked_account_id: credit ? null : f.linked_account_id,
  };
  if (f.cvv !== undefined || !id) fields.cvv = f.cvv ?? null;
  return upsert(db, 'cards', id, fields);
}

export async function archiveCard(db: Db, id: string): Promise<void> {
  const n = (await listAddons(db, id)).length;
  if (n > 0) {
    throw new InUseError(
      `Archive its ${String(n)} add-on ${n === 1 ? 'card' : 'cards'} first: ${n === 1 ? 'it shares' : 'they share'} this card’s bill.`,
    );
  }
  await archive(db, 'cards', id);
}

export const restoreCard = (db: Db, id: string) => archive(db, 'cards', id, null);

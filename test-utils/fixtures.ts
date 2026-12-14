import { saveAccount, type AccountFields } from '@/data/accounts';
import { saveBank } from '@/data/banks';
import { saveCard, type CardFields } from '@/data/cards';
import { brandIdFor } from '@/data/gift-brands';
import { saveGiftCard, type GiftCardFields } from '@/data/gift-cards';
import { SELF_ID } from '@/data/people';
import type { Db } from '@/db/types';

// Fake data only (test card numbers from the card networks' published test ranges).

export async function addAccount(db: Db, over: Partial<AccountFields> = {}) {
  const bank_id = over.bank_id ?? (await saveBank(db, { name: 'HDFC Bank', helpline: null }));
  const fields: AccountFields = {
    bank_id,
    person_id: SELF_ID,
    holder_name: 'Test Person',
    type: 'savings',
    number: '50100123454521',
    customer_id: null,
    ifsc: 'HDFC0001234',
    upi_id: 'test@hdfc',
    branch: 'Test branch',
    nominee: 'Spouse',
    notes: 'test note',
    ...over,
  };
  return { id: await saveAccount(db, fields), bank_id };
}

export async function addCard(db: Db, over: Partial<CardFields> = {}) {
  const bank_id = over.bank_id ?? (await saveBank(db, { name: 'HDFC Bank', helpline: null }));
  const fields: CardFields = {
    kind: 'credit',
    bank_id,
    person_id: SELF_ID,
    name: 'Test Credit',
    nickname: null,
    number: '4111111111111111',
    expiry_month: 3,
    expiry_year: 2029,
    name_on_card: 'Test Person',
    cvv: null,
    notes: null,
    statement_day: 28,
    due_day: 18,
    credit_limit_paise: 50_000_000,
    remind_days_before: 3,
    linked_account_id: null,
    network: null,
    variant: null,
    primary_card_id: null,
    is_addon: false,
    track_bill_paid: true,
    ...over,
  };
  return { id: await saveCard(db, fields), bank_id };
}

/** A gift card (fake number and PIN); returns its id. */
export const addGiftCard = async (
  db: Db,
  { brand = 'Tanishq', ...over }: Partial<GiftCardFields> & { brand?: string } = {},
) =>
  saveGiftCard(db, {
    person_id: SELF_ID,
    brand_id: over.brand_id ?? (await brandIdFor(db, brand)),
    number: '7012334590814471',
    pin: '123456',
    balance_paise: 1_334_500,
    value_paise: 2_500_000,
    expiry_date: '2026-12-26',
    notes: null,
    ...over,
  });

import { archiveAccount, listArchivedAccounts, restoreAccount } from '@/data/accounts';
import {
  archiveCard,
  getCard,
  getCardNotes,
  listAddons,
  listArchivedCards,
  listCards,
  restoreCard,
  saveCard,
} from '@/data/cards';
import { setBillPaid } from '@/data/bill-payments';
import { InUseError } from '@/data/store';
import type { Db } from '@/db/types';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

let db: Db;
beforeEach(async () => {
  db = await vaultDb();
});

test('network is derived from the number unless one is picked; variant is saved', async () => {
  const { id: a } = await addCard(db);
  const { id: b } = await addCard(db, { network: 'rupay', variant: 'Platinum' });
  expect(await getCard(db, a)).toMatchObject({ network: 'visa', variant: null });
  expect(await getCard(db, b)).toMatchObject({ network: 'rupay', variant: 'Platinum' });
});

test('an add-on keeps no bill of its own and is listed under its primary', async () => {
  const { id: primary, bank_id } = await addCard(db, { name: 'Infinia' });
  const { id: addon } = await addCard(db, { bank_id, name: 'Infinia', primary_card_id: primary });
  expect(await getCard(db, addon)).toMatchObject({
    primary_card_id: primary,
    is_addon: 1,
    statement_day: null,
    due_day: null,
    credit_limit_paise: null,
    remind_days_before: null,
  });
  expect((await listAddons(db, primary)).map((c) => c.id)).toEqual([addon]);
  expect(await listAddons(db, addon)).toEqual([]);
});

test('an add-on whose primary is not in the vault: flagged, no primary, no bill at all', async () => {
  const { id, bank_id } = await addCard(db, { is_addon: true, name: 'Father’s add-on' });
  expect(await getCard(db, id)).toMatchObject({
    is_addon: 1,
    primary_card_id: null,
    statement_day: null,
    due_day: null,
    credit_limit_paise: null,
    remind_days_before: null,
    track_bill_paid: 0,
  });
  // Linking it later makes it a normal linked add-on.
  const { id: primary } = await addCard(db, { bank_id });
  const card = await getCard(db, id);
  if (!card) throw new Error('fixture');
  await addCard(db, { bank_id, is_addon: true, primary_card_id: primary }); // a linked one
  await saveCard(
    db,
    {
      ...card,
      notes: null,
      cvv: undefined,
      track_bill_paid: false,
      is_addon: true,
      primary_card_id: primary,
    },
    id,
  );
  expect(await getCard(db, id)).toMatchObject({ is_addon: 1, primary_card_id: primary });
  expect(await getCard(db, primary)).toMatchObject({ is_addon: 0 });
  expect((await listAddons(db, primary)).map((c) => c.id)).toContain(id);
});

test('a debit card is never an add-on', async () => {
  const { id: primary, bank_id } = await addCard(db);
  const { id } = await addCard(db, { bank_id, kind: 'debit', primary_card_id: primary });
  expect((await getCard(db, id))?.primary_card_id).toBeNull();
  const { id: flagged } = await addCard(db, { bank_id, kind: 'debit', is_addon: true });
  expect((await getCard(db, flagged))?.is_addon).toBe(0);
});

test('a primary card with add-ons in use cannot be archived', async () => {
  const { id: primary, bank_id } = await addCard(db);
  const { id: addon } = await addCard(db, { bank_id, primary_card_id: primary });
  await expect(archiveCard(db, primary)).rejects.toThrow(
    new InUseError('Archive its 1 add-on card first: it shares this card’s bill.'),
  );
  await archiveCard(db, addon);
  await archiveCard(db, primary);
  expect(await listCards(db)).toEqual([]);
});

test('archived cards and accounts are listed, newest first, and can be restored', async () => {
  const { id: card } = await addCard(db, { name: 'Old card' });
  const { id: account } = await addAccount(db);
  await archiveCard(db, card);
  await archiveAccount(db, account);
  expect((await listArchivedCards(db)).map((c) => c.name)).toEqual(['Old card']);
  expect((await listArchivedAccounts(db)).map((a) => a.id)).toEqual([account]);
  await restoreCard(db, card);
  await restoreAccount(db, account);
  expect((await listCards(db)).map((c) => c.id)).toEqual([card]);
  expect(await listArchivedCards(db)).toEqual([]);
  expect(await listArchivedAccounts(db)).toEqual([]);
});

test('bill tracking: on by default, kept off when turned off, never on add-ons or debit', async () => {
  const { id: on, bank_id } = await addCard(db);
  const { id: off } = await addCard(db, { bank_id, track_bill_paid: false });
  const { id: addon } = await addCard(db, { bank_id, primary_card_id: on });
  const { id: debit } = await addCard(db, { bank_id, kind: 'debit' });
  const track = async (id: string) => (await getCard(db, id))?.track_bill_paid;
  expect([await track(on), await track(off), await track(addon), await track(debit)]).toEqual([
    1, 0, 0, 0,
  ]);
});

test('mark a bill paid, then undo (the mark lives in bill_payments)', async () => {
  const { id } = await addCard(db);
  expect((await getCard(db, id))?.paid_dues).toBeNull();
  await setBillPaid(db, id, '2026-12-18', true);
  expect((await getCard(db, id))?.paid_dues).toBe('2026-12-18');
  await setBillPaid(db, id, '2026-12-18', false);
  expect((await getCard(db, id))?.paid_dues).toBeNull();
});

test('editing a card keeps its paid bill', async () => {
  const { id, bank_id } = await addCard(db);
  await setBillPaid(db, id, '2026-12-18', true);
  await addCard(db, { bank_id }); // unrelated save
  const card = await getCard(db, id);
  if (!card) throw new Error('fixture');
  await saveCard(
    db,
    {
      kind: 'credit',
      bank_id,
      person_id: card.person_id,
      name: 'Renamed',
      nickname: null,
      number: card.number,
      expiry_month: card.expiry_month,
      expiry_year: card.expiry_year,
      name_on_card: null,
      notes: null,
      statement_day: 28,
      due_day: 18,
      credit_limit_paise: null,
      remind_days_before: 3,
      linked_account_id: null,
      network: null,
      variant: null,
      primary_card_id: null,
      is_addon: false,
      track_bill_paid: true,
    },
    id,
  );
  expect(await getCard(db, id)).toMatchObject({ name: 'Renamed', paid_dues: '2026-12-18' });
});

test('card notes are secret: the card carries only has_notes; the text needs getCardNotes', async () => {
  const { id } = await addCard(db, { notes: 'test note' });
  const card = await getCard(db, id);
  expect(card).toMatchObject({ has_notes: 1 });
  expect(card).not.toHaveProperty('notes');
  expect(await getCardNotes(db, id)).toBe('test note');
  const { id: blank } = await addCard(db, { notes: '' });
  expect(await getCard(db, blank)).toMatchObject({ has_notes: 0 });
});

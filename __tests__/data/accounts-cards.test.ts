import {
  archiveAccount,
  getAccount,
  customerIdAt,
  getAccountSecrets,
  lastSelfHolderName,
  listAccounts,
  saveAccount,
} from '@/data/accounts';
import { archiveCard, getCard, getCardCvv, listCards, saveCard } from '@/data/cards';
import { addPerson, SELF_ID } from '@/data/people';
import type { Db } from '@/db/types';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

let db: Db;
beforeEach(async () => {
  db = await vaultDb();
});

describe('accounts', () => {
  test('lists without secrets; secrets come from their own call', async () => {
    const { id } = await addAccount(db);
    const [row] = await listAccounts(db);
    expect(row).toMatchObject({ id, type: 'savings', last4: '4521', has_notes: 1 });
    expect(row).not.toHaveProperty('number');
    expect(row).not.toHaveProperty('notes');
    expect(await getAccount(db, id)).toMatchObject({ ifsc: 'HDFC0001234', upi_id: 'test@hdfc' });
    expect(row).not.toHaveProperty('customer_id');
    expect(row).toMatchObject({ customer_id_end: null });
    expect(await getAccountSecrets(db, id)).toEqual({
      number: '50100123454521',
      notes: 'test note',
      customer_id: null,
    });
  });

  test('edit updates fields and last 4, and keeps created_at', async () => {
    const { id, bank_id } = await addAccount(db);
    const before = await db.getFirstAsync<{ created_at: string }>(
      'SELECT created_at FROM accounts WHERE id = ?',
      id,
    );
    await saveAccount(
      db,
      {
        bank_id,
        person_id: (await getAccount(db, id))?.person_id ?? '',
        holder_name: null,
        type: 'salary',
        number: '000099998888',
        customer_id: null,
        ifsc: null,
        upi_id: null,
        branch: null,
        nominee: null,
        notes: null,
      },
      id,
    );
    expect(await getAccount(db, id)).toMatchObject({
      type: 'salary',
      last4: '8888',
      ifsc: null,
      has_notes: 0,
    });
    const after = await db.getFirstAsync<{ created_at: string; updated_at: string }>(
      'SELECT created_at, updated_at FROM accounts WHERE id = ?',
      id,
    );
    expect(after?.created_at).toBe(before?.created_at);
  });

  test('holder name is saved and shown; Self’s last one is the suggestion', async () => {
    expect(await lastSelfHolderName(db)).toBeNull();
    const { id, bank_id } = await addAccount(db, { holder_name: 'Old Name' });
    expect(await getAccount(db, id)).toMatchObject({ holder_name: 'Old Name' });
    await db.runAsync("UPDATE accounts SET updated_at = '2000-01-01T00:00:00.000Z'");
    await addAccount(db, { bank_id, holder_name: 'Test Person' });
    await addAccount(db, {
      bank_id,
      holder_name: 'Someone Else',
      person_id: await addPerson(db, 'Brother'),
    });
    await addAccount(db, { bank_id, holder_name: null });
    expect(await lastSelfHolderName(db)).toBe('Test Person');
  });

  test('customer ID: secret, only its end listed; suggested per person and bank', async () => {
    const { id, bank_id } = await addAccount(db, { customer_id: 'CUST1234582' });
    expect(await getAccount(db, id)).toMatchObject({ customer_id_end: '82' });
    expect((await getAccountSecrets(db, id))?.customer_id).toBe('CUST1234582');
    const brother = await addPerson(db, 'Brother');
    await addAccount(db, { bank_id, person_id: brother, customer_id: 'BRO99' });
    const { bank_id: other } = await addAccount(db, { customer_id: 'ELSEWHERE' });
    expect(await customerIdAt(db, bank_id, SELF_ID)).toBe('CUST1234582');
    expect(await customerIdAt(db, bank_id, brother)).toBe('BRO99');
    expect(await customerIdAt(db, other, brother)).toBeNull();
  });

  test('archived accounts leave the list but stay readable', async () => {
    const { id } = await addAccount(db);
    await archiveAccount(db, id);
    expect(await listAccounts(db)).toEqual([]);
    expect((await getAccount(db, id))?.archived_at).toEqual(expect.any(String));
  });

  test('unknown id gives null', async () => {
    expect(await getAccount(db, 'nope')).toBeNull();
    expect(await getAccountSecrets(db, 'nope')).toBeNull();
  });
});

describe('cards', () => {
  test('save derives last 4 and network; list and detail hide the CVV', async () => {
    const { id } = await addCard(db, { cvv: '123' });
    const [row] = await listCards(db);
    expect(row).toMatchObject({ id, last4: '1111', network: 'visa', has_cvv: 1 });
    expect(row).not.toHaveProperty('number');
    expect(row).not.toHaveProperty('cvv');
    const card = await getCard(db, id);
    expect(card).toMatchObject({ number: '4111111111111111', due_day: 18, has_cvv: 1 });
    expect(card).not.toHaveProperty('cvv');
    expect(await getCardCvv(db, id)).toBe('123');
  });

  test('editing without a CVV keeps it; null removes it', async () => {
    const { id, bank_id } = await addCard(db, { cvv: '123' });
    const card = await getCard(db, id);
    if (!card) throw new Error('missing');
    const fields = {
      ...card,
      notes: null,
      bank_id,
      cvv: undefined,
      name: 'Renamed',
      track_bill_paid: true,
      is_addon: false,
    };
    await saveCard(db, fields, id);
    expect(await getCardCvv(db, id)).toBe('123');
    expect((await getCard(db, id))?.name).toBe('Renamed');
    await saveCard(db, { ...fields, cvv: null }, id);
    expect(await getCardCvv(db, id)).toBeNull();
  });

  test('debit card links to an account; credit-only fields are cleared for debit', async () => {
    const { id: accountId, bank_id } = await addAccount(db);
    const { id } = await addCard(db, {
      bank_id,
      kind: 'debit',
      number: '5555555555554444',
      linked_account_id: accountId,
    });
    expect(await getCard(db, id)).toMatchObject({
      network: 'mastercard',
      linked_account_id: accountId,
      due_day: null,
      statement_day: null,
      credit_limit_paise: null,
      remind_days_before: null,
    });
  });

  test('credit card drops a linked account', async () => {
    const { id: accountId, bank_id } = await addAccount(db);
    const { id } = await addCard(db, { bank_id, linked_account_id: accountId });
    expect((await getCard(db, id))?.linked_account_id).toBeNull();
  });

  test('archive hides the card from the list', async () => {
    const { id } = await addCard(db);
    await archiveCard(db, id);
    expect(await listCards(db)).toEqual([]);
    expect(await getCard(db, 'nope')).toBeNull();
    expect(await getCardCvv(db, 'nope')).toBeNull();
  });
});

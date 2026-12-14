import { listLocalCopies, makeBackup } from '@/backup/backup-files';
import { openBackup } from '@/backup/format';
import { parseDump } from '@/backup/vault-data';
import { createVaultKeys } from '@/crypto/key-wrap';
import { archiveAccount, getAccount } from '@/data/accounts';
import { bankLine, listBankItems, listBankSummaries } from '@/data/bank-items';
import { listBanks, saveBank } from '@/data/banks';
import { archiveCard, getCard } from '@/data/cards';
import { resolveBankId } from '@/data/bank-catalog';
import { deleteAccountForever, deleteBankForever, deleteCardForever } from '@/data/delete-forever';
import { addPerson } from '@/data/people';
import { InUseError } from '@/data/store';
import type { Db } from '@/db/types';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { vaultDb } from '../../test-utils/node-db';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
let mockVault: object | null = null;
jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(mockVault) }));

const PW = 'a long family phrase';
let db: Db;
let dek: Parameters<typeof makeBackup>[1];

const bank = (name: string) => saveBank(db, { name, helpline: null });

beforeEach(async () => {
  mockFs.reset();
  const made = await createVaultKeys(PW, { N: 2 ** 10, r: 8, p: 1 });
  mockVault = { keys: made.keys };
  dek = made.dek;
  db = await vaultDb();
});

describe('bank summaries', () => {
  test('every bank, in use or not, with what it holds', async () => {
    const hdfc = await bank('HDFC Bank');
    const spouse = await addPerson(db, 'Spouse');
    await addCard(db, { bank_id: hdfc, name: 'Infinia' });
    await addCard(db, { bank_id: hdfc, kind: 'debit', name: 'Millennia', person_id: spouse });
    await addAccount(db, { bank_id: hdfc });
    const icici = await bank('ICICI Bank');
    await addCard(db, { bank_id: icici });
    await archiveCard(db, (await addCard(db, { bank_id: icici })).id);
    const e2e = await bank('E2E Test Bank');
    await archiveCard(db, (await addCard(db, { bank_id: e2e })).id);
    await archiveAccount(db, (await addAccount(db, { bank_id: e2e })).id);
    await bank('Kotak Mahindra Bank');

    expect((await listBankSummaries(db)).map((s) => [s.bank.name, s.inUse, s.summary])).toEqual([
      ['E2E Test Bank', false, 'Nothing active · 2 archived'],
      ['HDFC Bank', true, '2 cards · 1 account'],
      ['ICICI Bank', true, '1 card · 1 archived'],
      ['Kotak Mahindra Bank', false, 'Nothing saved yet'],
    ]);
  });

  test('items in a bank: active first, cards before accounts; owners and counts line', async () => {
    const hdfc = await bank('HDFC Bank');
    const spouse = await addPerson(db, 'Spouse');
    await addAccount(db, { bank_id: hdfc });
    await archiveCard(db, (await addCard(db, { bank_id: hdfc, name: 'Regalia' })).id);
    await addCard(db, { bank_id: hdfc, kind: 'debit', name: 'Millennia', person_id: spouse });
    await addCard(db, { bank_id: hdfc, name: 'Infinia' });

    const items = await listBankItems(db, hdfc);
    expect(items.map((i) => [i.title, i.meta, i.archived])).toEqual([
      ['Infinia ••1111', 'Credit card · Self', false],
      ['Millennia ••1111', 'Debit card · Spouse', false],
      ['Savings ••4521', 'Account · Self', false],
      ['Regalia ••1111', 'Credit card · Self', true],
    ]);
    expect(bankLine(items)).toBe('Self, Spouse · 2 cards · 1 account · 1 archived');
    expect(bankLine([])).toBe('Nothing saved yet');
  });
});

describe('delete a bank forever', () => {
  test('blocked while anything active uses it', async () => {
    const hdfc = await bank('HDFC Bank');
    await addCard(db, { bank_id: hdfc });
    await expect(deleteBankForever(db, dek, hdfc)).rejects.toBeInstanceOf(InUseError);
    expect(await listBanks(db)).toHaveLength(1);
    expect(listLocalCopies()).toHaveLength(0);
  });

  test('takes its archived items with it, unlinks cards elsewhere, saves a copy first', async () => {
    const e2e = await bank('E2E Test Bank');
    const other = await bank('Axis Bank');
    const { id: account } = await addAccount(db, { bank_id: e2e });
    const { id: primary } = await addCard(db, { bank_id: e2e });
    const { id: addon } = await addCard(db, { bank_id: e2e, primary_card_id: primary });
    const { id: debitElsewhere } = await addCard(db, {
      bank_id: other,
      kind: 'debit',
      linked_account_id: account,
    });
    await archiveCard(db, addon);
    await archiveCard(db, primary);
    await archiveAccount(db, account);

    await deleteBankForever(db, dek, e2e);

    expect((await listBanks(db)).map((b) => b.name)).toEqual(['Axis Bank']);
    expect(await getCard(db, primary)).toBeNull();
    expect(await getCard(db, addon)).toBeNull();
    expect(await getAccount(db, account)).toBeNull();
    expect((await getCard(db, debitElsewhere))?.linked_account_id).toBeNull();

    // The copy on the phone was taken before the delete: it still has them.
    const [copy] = listLocalCopies();
    if (!copy) throw new Error('no local copy');
    const { data } = await openBackup(JSON.parse(await copy.text()) as never, { password: PW });
    const tables = parseDump(data).tables;
    expect(tables.banks).toHaveLength(2);
    expect(tables.cards).toHaveLength(3);
  });

  test('a built-in bank is never deleted', async () => {
    const sbi = await resolveBankId(db, 'catalog:State Bank of India');
    await expect(deleteBankForever(db, dek, sbi)).rejects.toThrow(
      'Built-in banks can’t be deleted.',
    );
    expect(await listBanks(db)).toHaveLength(1);
    expect(listLocalCopies()).toHaveLength(0);
  });

  test('an empty bank just goes', async () => {
    const spare = await bank('Spare');
    await deleteBankForever(db, dek, spare);
    expect(await listBanks(db)).toEqual([]);
  });

  test('no copy can be written (no vault file): nothing is deleted', async () => {
    const spare = await bank('Spare');
    mockVault = null;
    await expect(deleteBankForever(db, dek, spare)).rejects.toThrow();
    expect(await listBanks(db)).toHaveLength(1);
  });
});

describe('delete forever from Archived', () => {
  test('an archived card goes, after a local copy', async () => {
    const { id } = await addCard(db);
    await archiveCard(db, id);
    await deleteCardForever(db, dek, id);
    expect(await getCard(db, id)).toBeNull();
    expect(listLocalCopies()).toHaveLength(1);
  });

  test('a card that is not archived is left alone', async () => {
    const { id } = await addCard(db);
    await deleteCardForever(db, dek, id);
    expect(await getCard(db, id)).not.toBeNull();
  });

  test('a primary card with add-ons is blocked', async () => {
    const { id: primary, bank_id } = await addCard(db);
    const { id: addon } = await addCard(db, { bank_id, primary_card_id: primary });
    await archiveCard(db, addon);
    await archiveCard(db, primary);
    await expect(deleteCardForever(db, dek, primary)).rejects.toThrow(
      new InUseError('Delete its add-on cards first: they share this card’s bill.'),
    );
    await deleteCardForever(db, dek, addon);
    await deleteCardForever(db, dek, primary);
    expect(await getCard(db, primary)).toBeNull();
  });

  test('an archived account goes and cards pointing at it are unlinked', async () => {
    const { id: account, bank_id } = await addAccount(db);
    const { id: debit } = await addCard(db, {
      bank_id,
      kind: 'debit',
      linked_account_id: account,
    });
    await archiveAccount(db, account);
    await deleteAccountForever(db, dek, account);
    expect(await getAccount(db, account)).toBeNull();
    expect((await getCard(db, debit))?.linked_account_id).toBeNull();
  });

  test('an account that is not archived keeps its links', async () => {
    const { id: account, bank_id } = await addAccount(db);
    const { id: debit } = await addCard(db, {
      bank_id,
      kind: 'debit',
      linked_account_id: account,
    });
    await deleteAccountForever(db, dek, account);
    expect(await getAccount(db, account)).not.toBeNull();
    expect((await getCard(db, debit))?.linked_account_id).toBe(account);
  });
});

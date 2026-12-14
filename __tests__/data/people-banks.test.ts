import { archiveAccount } from '@/data/accounts';
import { listBanks, saveBank } from '@/data/banks';
import {
  addPerson,
  deletePerson,
  listPeople,
  listPeopleWithCounts,
  renamePerson,
  SELF_ID,
} from '@/data/people';
import { InUseError } from '@/data/store';
import type { Db } from '@/db/types';

import { vaultDb } from '../../test-utils/node-db';
import { addAccount, addCard, addGiftCard } from '../../test-utils/fixtures';

let db: Db;
beforeEach(async () => {
  db = await vaultDb();
});

describe('people', () => {
  test('Self comes first, added people follow in order', async () => {
    await addPerson(db, '  Spouse ');
    await addPerson(db, 'Father');
    expect((await listPeople(db)).map((p) => [p.name, p.is_self])).toEqual([
      ['Self', 1],
      ['Spouse', 0],
      ['Father', 0],
    ]);
  });

  test('counts what each person owns, archived items left out', async () => {
    const brother = await addPerson(db, 'Brother');
    await addAccount(db);
    await addCard(db);
    await addCard(db, { person_id: brother });
    await addGiftCard(db, { person_id: brother });
    await archiveAccount(db, (await addAccount(db, { person_id: brother })).id);
    const rows = await listPeopleWithCounts(db);
    expect(rows.map((p) => [p.name, p.accounts, p.cards, p.gifts])).toEqual([
      ['Self', 1, 1, 0],
      ['Brother', 0, 1, 1],
    ]);
  });

  test('rename', async () => {
    const id = await addPerson(db, 'Mom');
    await renamePerson(db, id, 'Mother');
    expect((await listPeople(db))[1]?.name).toBe('Mother');
  });

  test('Self cannot be renamed or deleted', async () => {
    await expect(renamePerson(db, SELF_ID, 'Me')).rejects.toThrow();
    await expect(deletePerson(db, SELF_ID)).rejects.toThrow();
  });

  test('a person with cards or accounts cannot be deleted; an unused one can', async () => {
    const spouse = await addPerson(db, 'Spouse');
    const unused = await addPerson(db, 'Uncle');
    const { id } = await addAccount(db, { person_id: spouse });
    await archiveAccount(db, id); // archived still counts: the row and its foreign key remain
    await expect(deletePerson(db, spouse)).rejects.toThrow(
      new InUseError(
        'Spouse can’t be removed: 1 card, account or gift card uses it, archived ones included.',
      ),
    );
    await deletePerson(db, unused);
    expect((await listPeople(db)).map((p) => p.name)).toEqual(['Self', 'Spouse']);
  });
});

test('a person with only a gift card cannot be deleted either', async () => {
  const father = await addPerson(db, 'Father');
  await addGiftCard(db, { person_id: father });
  await addGiftCard(db, { person_id: father });
  await expect(deletePerson(db, father)).rejects.toThrow(
    new InUseError(
      'Father can’t be removed: 2 cards, accounts or gift cards use it, archived ones included.',
    ),
  );
});

describe('banks', () => {
  test('create derives a short code and colour', async () => {
    const id = await saveBank(db, { name: 'Kotak Mahindra Bank', helpline: '1860 266 2666' });
    const [bank] = await listBanks(db);
    expect(bank).toMatchObject({
      id,
      name: 'Kotak Mahindra Bank',
      short_code: 'KOTAK',
      helpline: '1860 266 2666',
    });
    expect(bank).not.toHaveProperty('customer_id');
    expect(bank?.color).toMatch(/^#[0-9A-F]{6}$/);
  });

  test('banks list by name; editing keeps the colour', async () => {
    const b = await saveBank(db, { name: 'SBI Card', helpline: null });
    await saveBank(db, { name: 'Axis Bank', helpline: null });
    const before = (await listBanks(db)).find((x) => x.id === b);
    await saveBank(db, { name: 'SBI', helpline: null }, b);
    const banks = await listBanks(db);
    expect(banks.map((x) => x.name)).toEqual(['Axis Bank', 'SBI']);
    expect(banks[1]?.color).toBe(before?.color);
  });
});

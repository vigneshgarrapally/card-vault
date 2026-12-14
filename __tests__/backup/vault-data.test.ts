import { BadBackupError } from '@/backup/format';
import { applyDump, countDump, countsText, dumpVault, parseDump } from '@/backup/vault-data';
import { resolveBankId } from '@/data/bank-catalog';
import { addPerson, SELF_ID } from '@/data/people';
import type { Db } from '@/db/types';

import { listBillPayments, setBillPaid } from '@/data/bill-payments';
import { markGiftUsedUp } from '@/data/gift-cards';

import { addAccount, addCard, addGiftCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

async function filled(): Promise<Db> {
  const db = await vaultDb();
  await db.runAsync("INSERT INTO meta (key, value) VALUES ('recovery_key', 'TEST-KEY')");
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('lock_delay', '30000')");
  const spouse = await addPerson(db, 'Spouse');
  const { id: account, bank_id } = await addAccount(db);
  const { id: primary } = await addCard(db, { bank_id, cvv: '123', notes: 'a note' });
  await setBillPaid(db, primary, '2026-11-18', true);
  await setBillPaid(db, primary, '2026-12-18', true);
  await addCard(db, {
    bank_id,
    person_id: spouse,
    number: '5555555555554444',
    primary_card_id: primary,
  });
  await addCard(db, { bank_id, kind: 'debit', linked_account_id: account, variant: 'Platinum' });
  const { id: untracked } = await addCard(db, { bank_id, track_bill_paid: false });
  await db.runAsync(
    "UPDATE cards SET bill_paid_for = '2026-12-18' WHERE id = ?",
    untracked, // any value must survive the trip, even on an untracked card
  );
  await db.runAsync("UPDATE cards SET archived_at = '2026-12-01T00:00:00.000Z' WHERE cvv = '123'");
  await addGiftCard(db, { person_id: spouse, notes: 'gift note' });
  await markGiftUsedUp(db, await addGiftCard(db, { brand: 'Used Brand', pin: null }));
  return db;
}

test('export → wipe → restore reproduces every row and field', async () => {
  const before = await dumpVault(await filled());
  // JSON is how it travels in the file.
  const dump = parseDump(JSON.parse(JSON.stringify(before)));
  const fresh = await vaultDb();
  await applyDump(fresh, dump, 'replace');
  const after = await dumpVault(fresh);
  expect(after.tables).toEqual(before.tables);
  expect(after.settings).toEqual(before.settings);
  expect(after.tables.gift_cards).toHaveLength(2);
  expect(after.tables.bill_payments.map((p) => p.due_date)).toEqual(
    expect.arrayContaining(['2026-11-18', '2026-12-18']),
  );
  expect(after.tables.gift_brands.map((b) => [b.name, b.builtin])).toEqual(
    expect.arrayContaining([
      ['Tanishq', 1],
      ['Used Brand', 0],
    ]),
  );
  expect(
    after.tables.gift_cards.map((g) => [g.brand, g.pin === null, g.used_up_at === null]),
  ).toEqual(
    expect.arrayContaining([
      ['Tanishq', false, true],
      ['Used Brand', true, false],
    ]),
  );
  expect(countDump(dump)).toEqual({ banks: 1, cards: 4, accounts: 1, gift_cards: 2 });
  expect(after.tables.cards.map((c) => [c.track_bill_paid, c.bill_paid_for])).toEqual(
    expect.arrayContaining([
      [0, '2026-12-18'],
      [1, null],
    ]),
  );
  expect(dump.recovery_key).toBe('TEST-KEY');
});

test('replace drops what was on the phone; merge keeps it', async () => {
  const dump = await dumpVault(await filled());
  const phone = await vaultDb();
  const { id: mine } = await addCard(phone, { name: 'Only on phone' });
  await applyDump(phone, dump, 'merge');
  expect(await phone.getFirstAsync('SELECT id FROM cards WHERE id = ?', mine)).not.toBeNull();
  await applyDump(phone, dump, 'replace');
  expect(await phone.getFirstAsync('SELECT id FROM cards WHERE id = ?', mine)).toBeNull();
  expect((await dumpVault(phone)).tables.cards).toHaveLength(4);
});

test('merge keeps the newer copy of a record, by updated_at', async () => {
  const phone = await filled();
  const dump = await dumpVault(phone);
  const [older, newer] = dump.tables.cards;
  if (!older || !newer) throw new Error('fixture');
  await phone.runAsync(
    "UPDATE cards SET name = 'Phone newer', updated_at = '2030-01-01T00:00:00.000Z' WHERE id = ?",
    String(older.id),
  );
  await phone.runAsync(
    "UPDATE cards SET name = 'Phone older', updated_at = '2000-01-01T00:00:00.000Z' WHERE id = ?",
    String(newer.id),
  );
  await applyDump(phone, dump, 'merge');
  const name = async (id: unknown) =>
    (await phone.getFirstAsync<{ name: string }>('SELECT name FROM cards WHERE id = ?', String(id)))
      ?.name;
  expect(await name(older.id)).toBe('Phone newer');
  expect(await name(newer.id)).toBe(newer.name);
});

test('a failed restore changes nothing', async () => {
  const phone = await filled();
  const before = await dumpVault(phone);
  const dump = await dumpVault(await filled());
  dump.tables.cards.push({ ...dump.tables.cards[0], id: 'x', bank_id: 'no-such-bank' });
  await expect(applyDump(phone, dump, 'replace')).rejects.toThrow();
  expect((await dumpVault(phone)).tables).toEqual(before.tables);
});

test('data a newer app made, or with unknown columns, is unusable', async () => {
  const dump = await dumpVault(await filled());
  expect(() => parseDump({ ...dump, schema: 999 })).toThrow(BadBackupError);
  expect(() => parseDump({ nope: true })).toThrow(BadBackupError);
  const bad = { ...dump, tables: { ...dump.tables, banks: [{ id: 'b', 'name; DROP': 'x' }] } };
  await expect(applyDump(await vaultDb(), parseDump(bad), 'replace')).rejects.toThrow(
    BadBackupError,
  );
});

const NEW_COLUMNS = ['track_bill_paid', 'bill_paid_for'];

test('a backup made before bill tracking restores with tracking on and nothing paid', async () => {
  const dump = await dumpVault(await filled());
  const old = {
    ...dump,
    schema: 3,
    tables: {
      ...dump.tables,
      cards: dump.tables.cards.map((c) =>
        Object.fromEntries(Object.entries(c).filter(([k]) => !NEW_COLUMNS.includes(k))),
      ),
    },
  };
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(JSON.parse(JSON.stringify(old))), 'replace');
  const cards = (await dumpVault(fresh)).tables.cards;
  expect(cards).toHaveLength(4);
  expect(cards.every((c) => c.track_bill_paid === 1 && c.bill_paid_for === null)).toBe(true);
});

test('merge brings in a newer bill payment', async () => {
  const phone = await filled();
  const [first] = (await dumpVault(phone)).tables.cards;
  const id = String(first?.id);
  const dump = await dumpVault(phone);
  const paid = dump.tables.cards.map((c) =>
    c.id === id ? { ...c, bill_paid_for: '2027-01-18', updated_at: '2030-01-01T00:00:00.000Z' } : c,
  );
  await applyDump(phone, { ...dump, tables: { ...dump.tables, cards: paid } }, 'merge');
  expect(await phone.getFirstAsync('SELECT bill_paid_for FROM cards WHERE id = ?', id)).toEqual({
    bill_paid_for: '2027-01-18',
  });
});

test('a backup made before gift cards (no gift_cards in it) restores, and keeps the phone’s on merge', async () => {
  const dump = await dumpVault(await filled());
  const { gift_cards: _dropped, ...oldTables } = dump.tables;
  const old = JSON.parse(JSON.stringify({ ...dump, schema: 4, tables: oldTables })) as unknown;
  const phone = await vaultDb();
  const mine = await addGiftCard(phone, { brand: 'On phone' });
  await applyDump(phone, parseDump(old), 'merge');
  expect(await phone.getFirstAsync('SELECT brand FROM gift_cards WHERE id = ?', mine)).toEqual({
    brand: 'On phone',
  });
  await applyDump(phone, parseDump(old), 'replace');
  const after = await dumpVault(phone);
  expect(after.tables.gift_cards).toEqual([]);
  expect(after.tables.cards).toHaveLength(4);
});

test('merge keeps the newer copy of a gift card', async () => {
  const phone = await filled();
  const dump = await dumpVault(phone);
  const [first] = dump.tables.gift_cards;
  const id = String(first?.id);
  const newer = dump.tables.gift_cards.map((g) =>
    g.id === id ? { ...g, balance_paise: 1, updated_at: '2030-01-01T00:00:00.000Z' } : g,
  );
  const older = dump.tables.gift_cards.map((g) =>
    g.id === id ? { ...g, balance_paise: 2, updated_at: '2000-01-01T00:00:00.000Z' } : g,
  );
  await applyDump(phone, { ...dump, tables: { ...dump.tables, gift_cards: newer } }, 'merge');
  await applyDump(phone, { ...dump, tables: { ...dump.tables, gift_cards: older } }, 'merge');
  expect(
    await phone.getFirstAsync('SELECT balance_paise FROM gift_cards WHERE id = ?', id),
  ).toEqual({ balance_paise: 1 });
});

test('a backup made before account holder names restores with none', async () => {
  const dump = await dumpVault(await filled());
  const old = {
    ...dump,
    schema: 5,
    tables: {
      ...dump.tables,
      accounts: dump.tables.accounts.map(({ holder_name: _gone, ...a }) => a),
    },
  };
  expect(dump.tables.accounts[0]?.holder_name).toBe('Test Person');
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(JSON.parse(JSON.stringify(old))), 'replace');
  expect((await dumpVault(fresh)).tables.accounts.map((a) => a.holder_name)).toEqual([null]);
});

test('an old backup with a bank customer ID moves it to Self’s accounts there, on replace and merge', async () => {
  const phone = await filled();
  const spouse = (await dumpVault(phone)).tables.people.find((p) => p.name === 'Spouse')?.id;
  const [bank] = (await dumpVault(phone)).tables.banks;
  await addAccount(phone, { bank_id: String(bank?.id), person_id: String(spouse) });
  const dump = await dumpVault(phone);
  const old = JSON.parse(
    JSON.stringify({
      ...dump,
      schema: 6,
      tables: {
        ...dump.tables,
        banks: dump.tables.banks.map((b) => ({ ...b, customer_id: 'CUST82' })),
        accounts: dump.tables.accounts.map(({ customer_id: _new, ...a }) => a),
      },
    }),
  ) as unknown;
  const ids = async (db: Db) =>
    db.getAllAsync<{ person_id: string; customer_id: string | null }>(
      'SELECT person_id, customer_id FROM accounts ORDER BY person_id',
    );
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(old), 'replace');
  expect((await ids(fresh)).map((a) => a.customer_id).sort()).toEqual(['CUST82', null]);
  expect(await ids(fresh)).toContainEqual({ person_id: spouse, customer_id: null });
  expect(await fresh.getAllAsync('SELECT customer_id FROM banks')).toEqual([{ customer_id: null }]);

  // Merge: newer copies of the old rows bring the move with them (newer wins, as for any field).
  const newer = parseDump(old);
  for (const r of [...newer.tables.banks, ...newer.tables.accounts]) r.updated_at = '2030-01-01';
  await applyDump(phone, newer, 'merge');
  expect(await ids(phone)).toContainEqual({ person_id: SELF_ID, customer_id: 'CUST82' });
  expect(await ids(phone)).toContainEqual({ person_id: spouse, customer_id: null });
  expect(await phone.getAllAsync('SELECT customer_id FROM banks')).toEqual([{ customer_id: null }]);
});

test('a backup made before the built-in flag marks banks by exact built-in name', async () => {
  const phone = await vaultDb();
  await addAccount(phone); // "HDFC Bank", saved as custom
  await addAccount(phone, { bank_id: await resolveBankId(phone, 'catalog:Axis Bank') });
  const dump = await dumpVault(phone);
  expect(dump.tables.banks.map((b) => b.builtin).sort()).toEqual([0, 1]);
  const old = {
    ...dump,
    schema: 7,
    tables: { ...dump.tables, banks: dump.tables.banks.map(({ builtin: _new, ...b }) => b) },
  };
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(JSON.parse(JSON.stringify(old))), 'replace');
  expect(await fresh.getAllAsync('SELECT name, builtin FROM banks ORDER BY name')).toEqual([
    { name: 'Axis Bank', builtin: 1 },
    { name: 'HDFC Bank', builtin: 1 },
  ]);
  // A current backup keeps the flag as it was.
  const same = await vaultDb();
  await applyDump(same, parseDump(JSON.parse(JSON.stringify(dump))), 'replace');
  expect((await dumpVault(same)).tables.banks).toEqual(dump.tables.banks);
});

test('a backup made before schema 12 gets the HSBC rule on Replace and Merge', async () => {
  const phone = await vaultDb();
  const { bank_id: older } = await addAccount(phone);
  const { bank_id: newer } = await addAccount(phone);
  await phone.runAsync(
    "UPDATE banks SET name = 'hsbc bank', created_at = '2026-01-01' WHERE id = ?",
    older,
  );
  await phone.runAsync(
    "UPDATE banks SET name = 'HSBC', created_at = '2026-02-01' WHERE id = ?",
    newer,
  );
  await phone.runAsync('UPDATE banks SET builtin = 0');
  const dump = await dumpVault(phone);
  const banks = async (db: Db) =>
    db.getAllAsync('SELECT id, name, builtin FROM banks ORDER BY builtin DESC');
  const expected = [
    { id: older, name: 'HSBC', builtin: 1 },
    { id: newer, name: 'HSBC', builtin: 0 },
  ];
  const old = parseDump(JSON.parse(JSON.stringify({ ...dump, schema: 11 })));
  expect(old.tables.accounts.map((a) => a.bank_id).sort()).toEqual([newer, older].sort());

  const fresh = await vaultDb();
  await applyDump(fresh, old, 'replace');
  expect(await banks(fresh)).toEqual(expected);

  // Merge onto a phone that still holds the custom rows: the backup's newer rows bring the rule.
  for (const r of old.tables.banks) r.updated_at = '2030-01-01';
  await applyDump(phone, old, 'merge');
  expect(await banks(phone)).toEqual(expected);

  // A current backup keeps its banks as they are.
  const same = parseDump(JSON.parse(JSON.stringify(dump)));
  expect(same.tables.banks).toEqual(dump.tables.banks);
});

test('a backup made before the add-on flag sets it from the primary card', async () => {
  const phone = await filled();
  await addCard(phone, { is_addon: true, name: 'Unlinked' });
  const dump = await dumpVault(phone);
  expect(dump.tables.cards.filter((c) => c.is_addon === 1)).toHaveLength(2);
  const old = {
    ...dump,
    schema: 8,
    tables: { ...dump.tables, cards: dump.tables.cards.map(({ is_addon: _new, ...c }) => c) },
  };
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(JSON.parse(JSON.stringify(old))), 'replace');
  // Only the linked add-on can be told apart in an old backup (the unlinked one didn't exist then).
  expect(
    await fresh.getAllAsync('SELECT name FROM cards WHERE is_addon = 1 ORDER BY name'),
  ).toEqual([{ name: 'Test Credit' }]);
  // A current backup keeps the flag.
  const same = await vaultDb();
  await applyDump(same, parseDump(JSON.parse(JSON.stringify(dump))), 'replace');
  expect((await dumpVault(same)).tables.cards).toEqual(dump.tables.cards);
});

test('merge adds the backup’s bill marks and keeps the phone’s, even for the same bill', async () => {
  const phone = await filled();
  const dump = await dumpVault(phone);
  const primary = String(dump.tables.bill_payments[0]?.card_id);
  // The phone marks one more; the backup marked the same bill under another id, and an older one.
  await setBillPaid(phone, primary, '2027-01-18', true);
  const extra = [
    { ...dump.tables.bill_payments[0], id: 'other-id', due_date: '2027-01-18' },
    { ...dump.tables.bill_payments[0], id: 'older-id', due_date: '2026-10-18' },
  ];
  const backup = {
    ...dump,
    tables: { ...dump.tables, bill_payments: [...dump.tables.bill_payments, ...extra] },
  };
  await applyDump(phone, parseDump(JSON.parse(JSON.stringify(backup))), 'merge');
  expect((await listBillPayments(phone, primary)).map((p) => p.due_date)).toEqual([
    '2026-10-18',
    '2026-11-18',
    '2026-12-18',
    '2027-01-18',
  ]);
});

test('a backup made before bill_payments (schema 9) restores each card’s paid mark as a row', async () => {
  const phone = await vaultDb();
  const { id } = await addCard(phone);
  await addCard(phone, { name: 'Never paid' });
  await phone.runAsync(
    "UPDATE cards SET bill_paid_for = '2026-12-18', updated_at = '2026-12-10T05:00:00.000Z' WHERE id = ?",
    id,
  );
  const { bill_payments: _new, ...oldTables } = (await dumpVault(phone)).tables;
  const old = JSON.parse(
    JSON.stringify({ ...(await dumpVault(phone)), schema: 9, tables: oldTables }),
  ) as unknown;
  for (const mode of ['replace', 'merge'] as const) {
    const fresh = await vaultDb();
    await applyDump(fresh, parseDump(old), mode);
    expect(await listBillPayments(fresh)).toEqual([
      { card_id: id, due_date: '2026-12-18', marked_at: '2026-12-10T05:00:00.000Z' },
    ]);
  }
});

/** A backup from before gift card brands (schema 10): no gift_brands, no brand_id. */
function beforeBrands(dump: Awaited<ReturnType<typeof dumpVault>>): unknown {
  const { gift_brands: _gone, ...tables } = dump.tables;
  const gift_cards = tables.gift_cards.map(({ brand_id: _id, ...g }) => ({
    ...g,
    brand: g.brand === 'Tanishq' ? 'tanishq' : g.brand,
  }));
  return JSON.parse(JSON.stringify({ ...dump, schema: 10, tables: { ...tables, gift_cards } }));
}

test('a backup from before brands restores with its gift cards linked by name', async () => {
  const fresh = await vaultDb();
  await applyDump(fresh, parseDump(beforeBrands(await dumpVault(await filled()))), 'replace');
  const after = await dumpVault(fresh);
  expect(after.tables.gift_cards.map((g) => [g.brand, g.brand_id === 'gb-tanishq'])).toEqual(
    expect.arrayContaining([
      ['Tanishq', true],
      ['Used Brand', false],
    ]),
  );
  expect(after.tables.gift_cards.every((g) => g.brand_id)).toBe(true);
  expect(after.tables.gift_brands).toHaveLength(2);
});

test('merging a backup from before brands links to the phone’s brand of the same name', async () => {
  const phone = await vaultDb();
  await addGiftCard(phone, { brand: 'USED BRAND' });
  const [mine] = (await dumpVault(phone)).tables.gift_brands;
  await applyDump(phone, parseDump(beforeBrands(await dumpVault(await filled()))), 'merge');
  const after = await dumpVault(phone);
  expect(after.tables.gift_brands.map((b) => b.name).sort()).toEqual(['Tanishq', 'USED BRAND']);
  expect(after.tables.gift_cards.filter((g) => g.brand_id === mine?.id)).toHaveLength(2);
});

test('merge brings in brands by id: a built-in brand is the same row on every phone', async () => {
  const phone = await vaultDb();
  await addGiftCard(phone);
  await applyDump(phone, await dumpVault(await filled()), 'merge');
  const brands = (await dumpVault(phone)).tables.gift_brands;
  expect(brands.map((b) => b.name).sort()).toEqual(['Tanishq', 'Used Brand']);
});

test('counts read as a sentence; gift cards only when there are some', () => {
  expect(countsText({ banks: 4, cards: 8, accounts: 3, gift_cards: 2 })).toBe(
    '4 banks, 8 cards, 3 accounts and 2 gift cards',
  );
  expect(countsText({ banks: 1, cards: 1, accounts: 0, gift_cards: 1 })).toBe(
    '1 bank, 1 card, 0 accounts and 1 gift card',
  );
  expect(countsText({ banks: 1, cards: 1, accounts: 1, gift_cards: 0 })).toBe(
    '1 bank, 1 card and 1 account',
  );
});

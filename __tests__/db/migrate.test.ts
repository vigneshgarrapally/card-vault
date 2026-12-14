import { applyDump, dumpVault, parseDump } from '@/backup/vault-data';
import { migrate, MIGRATIONS } from '@/db/migrate';
import { SELF_ID } from '@/data/people';

import { nodeDb, vaultDb } from '../../test-utils/node-db';

const version = async (db: ReturnType<typeof nodeDb>) =>
  (await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key='schema_version'"))
    ?.value;

test('a new database gets every table, the latest version and the Self person', async () => {
  const db = nodeDb();
  await migrate(db);
  expect(await version(db)).toBe(String(MIGRATIONS.length));
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
  );
  expect(tables.map((t) => t.name)).toEqual([
    'accounts',
    'banks',
    'bill_payments',
    'cards',
    'gift_brands',
    'gift_cards',
    'meta',
    'people',
    'settings',
  ]);
  expect(await db.getAllAsync('SELECT id, name, is_self FROM people')).toEqual([
    { id: SELF_ID, name: 'Self', is_self: 1 },
  ]);
});

test('migrating from the previous schema keeps existing data', async () => {
  const db = nodeDb();
  await db.execAsync(MIGRATIONS[0] ?? '');
  await db.execAsync(
    "INSERT INTO meta VALUES ('schema_version', '1'), ('recovery_key', 'kept-value');",
  );
  const backup = jest.fn(() => Promise.resolve());
  await migrate(db, backup);
  expect(backup).toHaveBeenCalledTimes(1); // a local backup before the upgrade
  expect(await version(db)).toBe(String(MIGRATIONS.length));
  expect(await db.getFirstAsync("SELECT value FROM meta WHERE key='recovery_key'")).toEqual({
    value: 'kept-value',
  });
});

test('an up-to-date database runs nothing and a second run is harmless', async () => {
  const db = nodeDb();
  const backup = jest.fn(() => Promise.resolve());
  await migrate(db, backup); // a brand-new vault has nothing to back up
  await migrate(db, backup);
  expect(backup).not.toHaveBeenCalled();
  expect(await db.getAllAsync('SELECT id FROM people')).toHaveLength(1);
});

test('a failing migration leaves the database unchanged', async () => {
  const db = nodeDb();
  await db.execAsync('CREATE TABLE people (x TEXT);'); // clashes with migration 2
  await db.execAsync(MIGRATIONS[0] ?? '');
  await db.execAsync("INSERT INTO meta VALUES ('schema_version', '1');");
  await expect(migrate(db)).rejects.toThrow();
  expect(await version(db)).toBe('1');
  expect(await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name='banks'")).toBeNull();
});

test('migration 3 adds variant and primary card to cards and keeps existing cards', async () => {
  const db = nodeDb();
  for (const sql of MIGRATIONS.slice(0, 2)) await db.execAsync(sql);
  await db.execAsync(`INSERT INTO meta VALUES ('schema_version', '2');
    INSERT INTO banks VALUES ('b1', 'Test Bank', 'TB', '#000000', NULL, NULL, 't', 't');
    INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network, expiry_month,
      expiry_year, created_at, updated_at)
    VALUES ('c1', 'b1', '${SELF_ID}', 'credit', 'Kept', '4111111111111111', '1111', 'visa', 3, 2029, 't', 't');`);
  await migrate(db);
  expect(
    await db.getFirstAsync('SELECT name, network, variant, primary_card_id FROM cards'),
  ).toEqual({ name: 'Kept', network: 'visa', variant: null, primary_card_id: null });
});

test('migration 4 adds bill tracking to cards (on by default) and keeps existing cards', async () => {
  const db = nodeDb();
  for (const sql of MIGRATIONS.slice(0, 3)) await db.execAsync(sql);
  await db.execAsync(`INSERT INTO meta VALUES ('schema_version', '3');
    INSERT INTO banks VALUES ('b1', 'Test Bank', 'TB', '#000000', NULL, NULL, 't', 't');
    INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network, expiry_month,
      expiry_year, due_day, created_at, updated_at)
    VALUES ('c1', 'b1', '${SELF_ID}', 'credit', 'Kept', '4111111111111111', '1111', 'visa', 3, 2029, 18, 't', 't');`);
  await migrate(db);
  expect(
    await db.getFirstAsync('SELECT name, due_day, track_bill_paid, bill_paid_for FROM cards'),
  ).toEqual({ name: 'Kept', due_day: 18, track_bill_paid: 1, bill_paid_for: null });
});

test('migration 5 adds gift cards and keeps existing people and cards', async () => {
  const db = nodeDb();
  for (const sql of MIGRATIONS.slice(0, 4)) await db.execAsync(sql);
  await db.execAsync(`INSERT INTO meta VALUES ('schema_version', '4');
    INSERT INTO people VALUES ('p2', 'Spouse', 0, 1, 't', 't');
    INSERT INTO banks VALUES ('b1', 'Test Bank', 'TB', '#000000', NULL, NULL, 't', 't');
    INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network, expiry_month,
      expiry_year, created_at, updated_at)
    VALUES ('c1', 'b1', 'p2', 'credit', 'Kept', '4111111111111111', '1111', 'visa', 3, 2029, 't', 't');`);
  await migrate(db);
  expect(await db.getFirstAsync('SELECT name, person_id FROM cards')).toEqual({
    name: 'Kept',
    person_id: 'p2',
  });
  await db.runAsync(
    `INSERT INTO gift_cards (id, person_id, brand, balance_paise, created_at, updated_at)
     VALUES ('g1', 'p2', 'Test Brand', 100, 't', 't')`,
  );
  expect(
    await db.getFirstAsync('SELECT brand, pin, used_up_at, archived_at FROM gift_cards'),
  ).toEqual({ brand: 'Test Brand', pin: null, used_up_at: null, archived_at: null });
  // A gift card must belong to a person.
  await expect(
    Promise.resolve().then(() =>
      db.runAsync(
        `INSERT INTO gift_cards (id, person_id, brand, created_at, updated_at)
         VALUES ('g2', 'nobody', 'X', 't', 't')`,
      ),
    ),
  ).rejects.toThrow('FOREIGN KEY');
});

/** A vault at `version` with one bank (b1, its customer ID given) and one Self account (a1) at it. */
async function oldVault(version: number, customerId = 'NULL') {
  const db = nodeDb();
  for (const sql of MIGRATIONS.slice(0, version)) await db.execAsync(sql);
  await db.execAsync(`INSERT INTO meta VALUES ('schema_version', '${String(version)}');
    INSERT INTO banks (id, name, short_code, color, customer_id, helpline, created_at, updated_at)
    VALUES ('b1', 'Test Bank', 'TB', '#000000', ${customerId}, NULL, 't', 't');
    INSERT INTO accounts (id, bank_id, person_id, type, number, last4, created_at, updated_at)
    VALUES ('a1', 'b1', '${SELF_ID}', 'savings', '50100123454521', '4521', 't', 't');`);
  return db;
}

test('migration 6 adds the account holder name and keeps existing accounts', async () => {
  const db = await oldVault(5);
  await migrate(db);
  expect(await db.getFirstAsync('SELECT number, holder_name FROM accounts')).toEqual({
    number: '50100123454521',
    holder_name: null,
  });
});

test('migration 7 moves a bank’s customer ID to Self’s accounts there only, and clears the bank’s', async () => {
  const db = await oldVault(6, "'CUST82'");
  await db.execAsync(`INSERT INTO people VALUES ('p2', 'Brother', 0, 1, 't', 't');
    INSERT INTO banks VALUES ('b2', 'Other Bank', 'OB', '#000000', '', NULL, 't', 't');
    INSERT INTO accounts (id, bank_id, person_id, type, number, last4, created_at, updated_at)
    VALUES ('a2', 'b1', 'p2', 'savings', '123456789', '6789', 't', 't'),
           ('a3', 'b2', '${SELF_ID}', 'savings', '987654321', '4321', 't', 't');`);
  await migrate(db);
  expect(await db.getAllAsync('SELECT id, number, customer_id FROM accounts ORDER BY id')).toEqual([
    { id: 'a1', number: '50100123454521', customer_id: 'CUST82' },
    { id: 'a2', number: '123456789', customer_id: null },
    { id: 'a3', number: '987654321', customer_id: null },
  ]);
  expect(await db.getAllAsync('SELECT customer_id FROM banks')).toEqual([
    { customer_id: null },
    { customer_id: null },
  ]);
});

test('migration 8 marks banks named exactly like a built-in bank as built-in', async () => {
  const db = await oldVault(7);
  await db.execAsync(`INSERT INTO banks VALUES
    ('b2', 'HDFC Bank', 'HDFC', '#000000', NULL, NULL, 't', 't'),
    ('b3', 'hdfc bank', 'HDFC', '#000000', NULL, NULL, 't', 't');`);
  await migrate(db);
  expect(await db.getAllAsync('SELECT id, builtin FROM banks ORDER BY id')).toEqual([
    { id: 'b1', builtin: 0 },
    { id: 'b2', builtin: 1 },
    { id: 'b3', builtin: 0 },
  ]);
  expect(await db.getFirstAsync('SELECT number FROM accounts')).toEqual({
    number: '50100123454521',
  });
});

test('migration 9 flags existing add-ons (cards with a primary) and keeps them', async () => {
  const db = await oldVault(8);
  await db.execAsync(`INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network,
      expiry_month, expiry_year, primary_card_id, created_at, updated_at)
    VALUES ('p', 'b1', '${SELF_ID}', 'credit', 'Primary', '4111111111111111', '1111', 'visa', 3, 2029, NULL, 't', 't'),
           ('a', 'b1', '${SELF_ID}', 'credit', 'Add-on', '5555555555554444', '4444', 'mastercard', 3, 2029, 'p', 't', 't');`);
  await migrate(db);
  expect(
    await db.getAllAsync('SELECT id, primary_card_id, is_addon FROM cards ORDER BY id'),
  ).toEqual([
    { id: 'a', primary_card_id: 'p', is_addon: 1 },
    { id: 'p', primary_card_id: null, is_addon: 0 },
  ]);
});

test('migration 10 moves each card’s paid mark into bill_payments and keeps the old column', async () => {
  const db = await oldVault(9);
  await db.execAsync(`INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network,
      expiry_month, expiry_year, due_day, bill_paid_for, created_at, updated_at)
    VALUES ('p', 'b1', '${SELF_ID}', 'credit', 'Paid', '4111111111111111', '1111', 'visa', 3, 2029, 18,
              '2026-12-18', 't', '2026-12-10T05:00:00.000Z'),
           ('u', 'b1', '${SELF_ID}', 'credit', 'Unpaid', '5555555555554444', '4444', 'mastercard', 3, 2029, 18,
              NULL, 't', 't');`);
  await migrate(db);
  const rows = await db.getAllAsync<Record<string, string>>('SELECT * FROM bill_payments');
  const [{ id = '', ...row } = {}] = rows;
  expect(rows).toHaveLength(1);
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect([row]).toEqual([
    {
      card_id: 'p',
      due_date: '2026-12-18',
      marked_at: '2026-12-10T05:00:00.000Z',
      created_at: '2026-12-10T05:00:00.000Z',
      updated_at: '2026-12-10T05:00:00.000Z',
    },
  ]);
  expect(await db.getFirstAsync("SELECT bill_paid_for FROM cards WHERE id = 'p'")).toEqual({
    bill_paid_for: '2026-12-18',
  });
  // One row per card and due date; deleting a card takes its rows with it.
  await expect(
    Promise.resolve().then(() =>
      db.runAsync("INSERT INTO bill_payments VALUES ('x', 'p', '2026-12-18', 't', 't', 't')"),
    ),
  ).rejects.toThrow('UNIQUE');
  await db.runAsync("DELETE FROM cards WHERE id = 'p'");
  expect(await db.getAllAsync('SELECT id FROM bill_payments')).toEqual([]);
});

test('migration 11 links gift cards to brands: built-in by name (any case), others to custom brands', async () => {
  const db = await oldVault(10);
  await db.execAsync(`INSERT INTO gift_cards (id, person_id, brand, balance_paise, created_at, updated_at)
    VALUES ('g1', '${SELF_ID}', ' tanishq ', 100, 't', 't'),
           ('g2', '${SELF_ID}', 'Tanishq', 200, 't', 't'),
           ('g3', '${SELF_ID}', 'Lulu Mall', 300, 't', 't'),
           ('g4', '${SELF_ID}', 'lulu mall', 400, 't', 't'),
           ('g5', '${SELF_ID}', 'Spencer''s', 500, 't', 't');`);
  await migrate(db);
  const cards = await db.getAllAsync<{ id: string; brand: string; brand_id: string }>(
    'SELECT id, brand, brand_id, balance_paise FROM gift_cards ORDER BY id',
  );
  expect(cards.map((c) => [c.id, c.brand])).toEqual([
    ['g1', 'Tanishq'],
    ['g2', 'Tanishq'],
    ['g3', 'Lulu Mall'],
    ['g4', 'Lulu Mall'],
    ['g5', "Spencer's"],
  ]);
  expect(cards[0]?.brand_id).toBe('gb-tanishq');
  expect(cards[1]?.brand_id).toBe('gb-tanishq');
  expect(cards[2]?.brand_id).toBe(cards[3]?.brand_id);
  expect(cards[2]?.brand_id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(
    await db.getAllAsync('SELECT name, category, builtin FROM gift_brands ORDER BY name'),
  ).toEqual([
    { name: 'Lulu Mall', category: null, builtin: 0 },
    { name: "Spencer's", category: 'food', builtin: 1 },
    { name: 'Tanishq', category: 'beauty', builtin: 1 },
  ]);
});

test('migration 11 on a vault with no gift cards adds no brands', async () => {
  const db = await oldVault(10);
  await migrate(db);
  expect(await db.getAllAsync('SELECT id FROM gift_brands')).toEqual([]);
});

/** Banks b2, b3… with these names, each made a day after the last, and a card at the first. */
async function withBanks(db: ReturnType<typeof nodeDb>, names: string[]) {
  for (const [i, name] of names.entries()) {
    await db.runAsync(
      `INSERT INTO banks (id, name, short_code, color, created_at, updated_at)
       VALUES (?, ?, 'X', '#000000', ?, 't')`,
      `b${String(i + 2)}`,
      name,
      `2026-0${String(i + 1)}-01T00:00:00.000Z`,
    );
  }
  await db.execAsync(`INSERT INTO cards (id, bank_id, person_id, kind, name, number, last4, network,
      expiry_month, expiry_year, created_at, updated_at)
    VALUES ('c1', 'b2', '${SELF_ID}', 'credit', 'Visa Platinum', '4111111111111111', '1111', 'visa', 3, 2029, 't', 't');`);
}

test('migration 12 makes a typed-in HSBC bank the built-in HSBC and keeps its cards and accounts', async () => {
  const db = await oldVault(11);
  await withBanks(db, [' hsbc India ']);
  await db.runAsync("UPDATE accounts SET bank_id = 'b2'");
  await migrate(db);
  expect(
    await db.getAllAsync('SELECT id, name, short_code, builtin FROM banks ORDER BY id'),
  ).toEqual([
    { id: 'b1', name: 'Test Bank', short_code: 'TB', builtin: 0 },
    { id: 'b2', name: 'HSBC', short_code: 'HSBC', builtin: 1 },
  ]);
  expect(await db.getFirstAsync('SELECT bank_id, number FROM cards')).toEqual({
    bank_id: 'b2',
    number: '4111111111111111',
  });
  expect(await db.getFirstAsync('SELECT bank_id, number FROM accounts')).toEqual({
    bank_id: 'b2',
    number: '50100123454521',
  });
});

test('migration 12 with two HSBC banks converts only the oldest and leaves the other custom', async () => {
  const db = await oldVault(11);
  await withBanks(db, ['HSBC Bank', 'HSBC', 'HSBC Premier']);
  await db.runAsync("UPDATE banks SET created_at = '2027-01-01' WHERE id = 'b2'"); // now the newest
  await migrate(db);
  expect(await db.getAllAsync('SELECT id, name, builtin FROM banks ORDER BY id')).toEqual([
    { id: 'b1', name: 'Test Bank', builtin: 0 },
    { id: 'b2', name: 'HSBC Bank', builtin: 0 },
    { id: 'b3', name: 'HSBC', builtin: 1 },
    { id: 'b4', name: 'HSBC Premier', builtin: 0 },
  ]);
});

test('migration 12 leaves a vault without HSBC as it was', async () => {
  const db = await oldVault(11);
  await migrate(db);
  expect(await db.getAllAsync('SELECT name, builtin FROM banks')).toEqual([
    { name: 'Test Bank', builtin: 0 },
  ]);
});

test('the backup taken before an upgrade reads an old vault whose newer tables are missing', async () => {
  // open-db passes a local-copy writer as beforeUpgrade: it dumps the vault before migrating.
  for (const version of [5, 9, 10, 11]) {
    const db = await oldVault(version);
    let dump: Awaited<ReturnType<typeof dumpVault>> | null = null;
    await migrate(db, async () => {
      dump = await dumpVault(db);
    });
    expect(dump).toMatchObject({ schema: version });
    const fresh = await vaultDb();
    await applyDump(fresh, parseDump(JSON.parse(JSON.stringify(dump))), 'replace');
    expect((await dumpVault(fresh)).tables.accounts).toHaveLength(1);
  }
});

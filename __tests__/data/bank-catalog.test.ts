import { addBank, BANK_CATALOG, bankOptions, resolveBankId } from '@/data/bank-catalog';
import { listBanks, saveBank } from '@/data/banks';

import { vaultDb } from '../../test-utils/node-db';

test('21 banks, unique names, tile-sized short codes, hex colours', () => {
  expect(BANK_CATALOG).toHaveLength(21);
  expect(new Set(BANK_CATALOG.map((b) => b.name.toLowerCase())).size).toBe(21);
  for (const b of BANK_CATALOG) {
    expect(b.short_code).toMatch(/^[A-Z]{2,5}$/);
    expect(b.color).toMatch(/^#[0-9A-F]{6}$/);
  }
});

test('the picker lists your banks first, then the built-in ones you do not have yet', async () => {
  const db = await vaultDb();
  const mine = await saveBank(db, { name: 'hdfc bank', helpline: null });
  await saveBank(db, { name: 'My Co-op Bank', helpline: null });
  const options = bankOptions(await listBanks(db));
  expect(options.slice(0, 2).map((o) => o.label)).toEqual(['hdfc bank', 'My Co-op Bank']);
  expect(options[0]?.value).toBe(mine);
  expect(options).toHaveLength(2 + 20); // HDFC Bank is already yours
  expect(options.map((o) => o.label)).not.toContain('HDFC Bank');
  expect(options[2]).toEqual({
    value: 'catalog:State Bank of India',
    label: 'State Bank of India',
    short_code: 'SBI',
    color: '#1F5F8B',
    mine: false,
  });
  expect(options[0]?.mine).toBe(true);
});

test('a built-in bank is created on save, with its short code and colour, only once', async () => {
  const db = await vaultDb();
  const id = await resolveBankId(db, 'catalog:State Bank of India');
  expect(await listBanks(db)).toEqual([
    expect.objectContaining({
      id,
      name: 'State Bank of India',
      short_code: 'SBI',
      color: '#1F5F8B',
    }),
  ]);
  expect(await resolveBankId(db, 'catalog:State Bank of India')).toBe(id);
  expect(await resolveBankId(db, id)).toBe(id);
  await expect(resolveBankId(db, 'catalog:Nope Bank')).rejects.toThrow('Unknown bank');
});

test('a built-in bank: name and look locked, helpline editable', async () => {
  const db = await vaultDb();
  const id = await resolveBankId(db, 'catalog:State Bank of India');
  expect((await listBanks(db))[0]).toMatchObject({ builtin: 1 });
  await saveBank(db, { name: 'Bank Two', helpline: '1800 1234' }, id);
  expect((await listBanks(db))[0]).toMatchObject({
    name: 'State Bank of India',
    short_code: 'SBI',
    color: '#1F5F8B',
    helpline: '1800 1234',
    builtin: 1,
  });
});

test('a custom bank: renaming re-derives its short code', async () => {
  const db = await vaultDb();
  const id = await saveBank(db, { name: 'My Co-op Bank', helpline: null });
  expect((await listBanks(db))[0]).toMatchObject({ short_code: 'MY', builtin: 0 });
  await saveBank(db, { name: 'Bank Two', helpline: null }, id);
  expect((await listBanks(db))[0]).toMatchObject({ name: 'Bank Two', short_code: 'BANK' });
});

test('adding a bank by a built-in name gives the built-in bank, once; others are custom', async () => {
  const db = await vaultDb();
  const id = await addBank(db, { name: ' hdfc BANK ', helpline: null });
  expect((await listBanks(db))[0]).toMatchObject({
    id,
    name: 'HDFC Bank',
    short_code: 'HDFC',
    color: '#2B4C7E',
    builtin: 1,
  });
  expect(await addBank(db, { name: 'HDFC Bank', helpline: '1800 202 6161' })).toBe(id);
  expect((await listBanks(db))[0]).toMatchObject({ helpline: '1800 202 6161' });
  expect(await addBank(db, { name: 'HDFC Bank', helpline: null })).toBe(id);
  expect((await listBanks(db))[0]).toMatchObject({ helpline: '1800 202 6161' }); // kept
  const mine = await addBank(db, { name: 'My Co-op Bank', helpline: null });
  expect((await listBanks(db)).find((b) => b.id === mine)).toMatchObject({ builtin: 0 });
  expect(await resolveBankId(db, 'catalog:HDFC Bank')).toBe(id);
});

test('HSBC is built in, last; "HSBC Bank" and "HSBC India" (any case) give it too', async () => {
  expect(BANK_CATALOG.at(-1)).toMatchObject({ name: 'HSBC', short_code: 'HSBC' });
  const db = await vaultDb();
  const id = await addBank(db, { name: ' hsbc bank ', helpline: null });
  expect((await listBanks(db))[0]).toMatchObject({ id, name: 'HSBC', builtin: 1 });
  expect(await addBank(db, { name: 'HSBC India', helpline: null })).toBe(id);
  expect(await addBank(db, { name: 'HSBC', helpline: null })).toBe(id);
  const other = await addBank(db, { name: 'HSBC Premier', helpline: null });
  expect((await listBanks(db)).find((b) => b.id === other)).toMatchObject({ builtin: 0 });
});

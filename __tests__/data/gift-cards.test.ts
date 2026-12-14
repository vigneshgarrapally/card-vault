import { Buffer } from 'react-native-quick-crypto';

import { writeLocalCopy } from '@/backup/backup-files';
import { deleteGiftCardForever } from '@/data/delete-forever';
import {
  getGiftCard,
  getGiftPin,
  listArchivedGiftCards,
  listGiftCards,
  markGiftUsedUp,
  restoreGiftCard,
  saveGiftCard,
  setGiftBalance,
} from '@/data/gift-cards';
import { brandIdFor } from '@/data/gift-brands';
import { addPerson, SELF_ID } from '@/data/people';
import type { Db } from '@/db/types';

import { addGiftCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

jest.mock('@/backup/backup-files', () => ({ writeLocalCopy: jest.fn(() => Promise.resolve()) }));

const DEK = Buffer.alloc(32, 1);
let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  db = await vaultDb();
});

test('saved gift cards list without their PIN, expiring first, no expiry last', async () => {
  const spouse = await addPerson(db, 'Spouse');
  await addGiftCard(db, { brand: 'Never', expiry_date: null, pin: null });
  await addGiftCard(db, { brand: 'Later', expiry_date: '2027-06-10', person_id: spouse });
  await addGiftCard(db, { brand: 'Soon', expiry_date: '2026-12-26' });
  const list = await listGiftCards(db);
  expect(list.map((g) => [g.brand, g.owner, g.has_pin])).toEqual([
    ['Soon', 'Self', 1],
    ['Later', 'Spouse', 1],
    ['Never', 'Self', 0],
  ]);
  expect(JSON.stringify(list)).not.toContain('123456');
});

test('the PIN: read only on request; editing keeps it, replaces it, or removes it', async () => {
  const id = await addGiftCard(db);
  expect(await getGiftPin(db, id)).toBe('123456');
  const fields = {
    person_id: SELF_ID,
    brand_id: await brandIdFor(db, 'Renamed'),
    number: null,
    balance_paise: 100,
    value_paise: null,
    expiry_date: null,
    notes: 'n',
  };
  await saveGiftCard(db, fields, id); // pin undefined: keep
  expect(await getGiftPin(db, id)).toBe('123456');
  expect(await getGiftCard(db, id)).toMatchObject({ brand: 'Renamed', number: null, notes: 'n' });
  await saveGiftCard(db, { ...fields, pin: '9999' }, id);
  expect(await getGiftPin(db, id)).toBe('9999');
  await saveGiftCard(db, { ...fields, pin: null }, id);
  expect(await getGiftPin(db, id)).toBeNull();
  expect(await getGiftPin(db, 'missing')).toBeNull();
  expect(await getGiftCard(db, 'missing')).toBeNull();
});

test('update balance', async () => {
  const id = await addGiftCard(db);
  await setGiftBalance(db, id, 50_000);
  expect((await getGiftCard(db, id))?.balance_paise).toBe(50_000);
});

test('mark used up moves it to Archived; restore brings it back', async () => {
  const id = await addGiftCard(db);
  await markGiftUsedUp(db, id);
  expect(await listGiftCards(db)).toEqual([]);
  const [archived] = await listArchivedGiftCards(db);
  expect(archived).toMatchObject({ id, used_up_at: expect.any(String) as string });
  expect(archived?.archived_at).toBe(archived?.used_up_at);
  await restoreGiftCard(db, id);
  expect(await listArchivedGiftCards(db)).toEqual([]);
  expect(await getGiftCard(db, id)).toMatchObject({ used_up_at: null, archived_at: null });
});

test('delete forever: archived only, after a local copy', async () => {
  const active = await addGiftCard(db);
  await deleteGiftCardForever(db, DEK, active);
  expect(await getGiftCard(db, active)).not.toBeNull();

  const used = await addGiftCard(db);
  await markGiftUsedUp(db, used);
  jest.mocked(writeLocalCopy).mockRejectedValueOnce(new Error('disk full'));
  await expect(deleteGiftCardForever(db, DEK, used)).rejects.toThrow('disk full');
  expect(await getGiftCard(db, used)).not.toBeNull();

  await deleteGiftCardForever(db, DEK, used);
  expect(await getGiftCard(db, used)).toBeNull();
  expect(writeLocalCopy).toHaveBeenCalledWith(db, DEK);
});

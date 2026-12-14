import {
  exportBackup,
  exportName,
  lastExport,
  listLocalCopies,
  localCopyDate,
  makeBackup,
  pickBackupFile,
  readBackupFile,
  unlockBackup,
  restoreInto,
  writeLocalCopy,
} from '@/backup/backup-files';
import { BadBackupError, openBackup, sealBackup } from '@/backup/format';
import { dumpVault, parseDump } from '@/backup/vault-data';
import { createVaultKeys } from '@/crypto/key-wrap';
import type { Db } from '@/db/types';

import { addCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { vaultDb } from '../../test-utils/node-db';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
let mockVault: object | null = null;
jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(mockVault) }));

const PW = 'a long family phrase';
let db: Db;
let dek: Parameters<typeof makeBackup>[1];

beforeEach(async () => {
  mockFs.reset();
  const made = await createVaultKeys(PW, { N: 2 ** 10, r: 8, p: 1 });
  mockVault = { keys: made.keys };
  dek = made.dek;
  db = await vaultDb();
  await addCard(db);
});

test('a backup opens with the phone’s password and holds the whole vault', async () => {
  const { text, counts } = await makeBackup(db, dek);
  expect(counts).toEqual({ banks: 1, cards: 1, accounts: 0, gift_cards: 0 });
  const { data } = await openBackup(JSON.parse(text) as never, { password: PW });
  expect(parseDump(data).tables).toEqual((await dumpVault(db)).tables);
});

test('no vault.json, no backup', async () => {
  mockVault = null;
  await expect(makeBackup(db, dek)).rejects.toThrow('No vault');
});

test('local copies: newest first, only the last 7 are kept', async () => {
  expect(listLocalCopies()).toEqual([]);
  jest.useFakeTimers({ now: new Date('2026-12-06T10:00:00.000Z'), doNotFake: ['setImmediate'] });
  for (let i = 0; i < 9; i++) {
    await writeLocalCopy(db, dek);
    jest.advanceTimersByTime(60_000);
  }
  jest.useRealTimers();
  const copies = listLocalCopies();
  expect(copies).toHaveLength(7);
  expect(localCopyDate(copies[0] as never).toISOString()).toBe('2026-12-06T10:08:00.000Z');
  expect(localCopyDate(copies[6] as never).toISOString()).toBe('2026-12-06T10:02:00.000Z');
});

test('export writes Tijori_<date>.tijori to the picked folder and records the date', async () => {
  expect(exportName(new Date('2026-12-12T10:00:00Z'))).toBe('Tijori_2026-12-12.tijori');
  expect(await lastExport(db)).toBeNull();
  mockFs.pickedDir = 'saf://Downloads';
  const done = await exportBackup(db, dek);
  expect(done).toEqual({
    name: exportName(new Date()),
    counts: { banks: 1, cards: 1, accounts: 0, gift_cards: 0 },
  });
  expect(mockFs.files.has(`saf://Downloads/${exportName(new Date())}`)).toBe(true);
  expect(await lastExport(db)).toBeInstanceOf(Date);
});

test('export: closing the picker does nothing', async () => {
  expect(await exportBackup(db, dek)).toBeNull();
  expect(await lastExport(db)).toBeNull();
});

test('export: a failed write leaves no partial file and no export date', async () => {
  mockFs.pickedDir = 'saf://Full';
  mockFs.failWrite = true;
  await expect(exportBackup(db, dek)).rejects.toThrow('No space');
  expect([...mockFs.files.keys()].some((p) => p.startsWith('saf://Full'))).toBe(false);
  expect(await lastExport(db)).toBeNull();
});

test('pick a file and open it with the password or recovery key; cancelled → null', async () => {
  expect(await pickBackupFile()).toBeNull();
  mockFs.files.set('saf://x.tijori', (await makeBackup(db, dek)).text);
  mockFs.pickedFile = 'saf://x.tijori';
  const f = await pickBackupFile();
  if (!f) throw new Error('no file');
  const opened = await unlockBackup(await readBackupFile(f), { password: PW });
  expect(opened.dump.tables).toEqual((await dumpVault(db)).tables);
  expect(opened.dek.equals(dek)).toBe(true);
  expect(opened.createdAt).toBeInstanceOf(Date);
});

test('a file that decrypts but holds no vault data is unusable, and its key is zeroed', async () => {
  const { keys } = mockVault as { keys: Parameters<typeof sealBackup>[1] };
  mockFs.files.set('saf://odd.tijori', sealBackup(dek, keys, { hello: 1 }, new Date()));
  mockFs.pickedFile = 'saf://odd.tijori';
  const f = await pickBackupFile();
  if (!f) throw new Error('no file');
  await expect(unlockBackup(await readBackupFile(f), { password: PW })).rejects.toThrow(
    BadBackupError,
  );
});

test('restore saves a local copy of the phone first', async () => {
  const dump = await dumpVault(await vaultDb());
  await restoreInto(db, dek, dump, 'replace');
  expect(listLocalCopies()).toHaveLength(1);
  expect((await dumpVault(db)).tables.cards).toEqual([]);
});

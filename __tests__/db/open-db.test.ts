import * as SQLite from 'expo-sqlite';
import { Buffer } from 'react-native-quick-crypto';

import { writeLocalCopy } from '@/backup/backup-files';
import { deleteVaultDb, openVaultDb } from '@/db/open-db';
import { migrate } from '@/db/migrate';

const mockDb = {
  execAsync: jest.fn(() => Promise.resolve()),
  closeAsync: jest.fn(() => Promise.resolve()),
};
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(() => Promise.resolve(mockDb)),
  deleteDatabaseAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/db/migrate', () => ({
  migrate: jest.fn((_db: unknown, before: () => Promise<void>) => before()),
}));
jest.mock('@/backup/backup-files', () => ({ writeLocalCopy: jest.fn(() => Promise.resolve()) }));

const dek = Buffer.alloc(32, 0xab);

beforeEach(() => {
  jest.clearAllMocks();
});

test('keys the database with the raw DEK, then migrates', async () => {
  await expect(openVaultDb(dek)).resolves.toBe(mockDb);
  expect(mockDb.execAsync).toHaveBeenNthCalledWith(1, `PRAGMA key = "x'${'ab'.repeat(32)}'";`);
  expect(mockDb.execAsync).toHaveBeenNthCalledWith(2, 'PRAGMA foreign_keys = ON;');
  expect(migrate).toHaveBeenCalledWith(mockDb, expect.any(Function));
  expect(writeLocalCopy).toHaveBeenCalledWith(mockDb, dek); // the before-upgrade backup
});

test('closes the database if keying or migrating fails', async () => {
  jest.mocked(migrate).mockRejectedValueOnce(new Error('file is not a database'));
  await expect(openVaultDb(dek)).rejects.toThrow('file is not a database');
  expect(mockDb.closeAsync).toHaveBeenCalled();
});

test('delete ignores a missing file', async () => {
  jest.mocked(SQLite.deleteDatabaseAsync).mockRejectedValueOnce(new Error('not found'));
  await expect(deleteVaultDb()).resolves.toBeUndefined();
});

import { Buffer } from 'react-native-quick-crypto';

import { startAutoBackup, stopAutoBackup } from '@/backup/auto-backup';
import { writeLocalCopy } from '@/backup/backup-files';
import type { Db } from '@/db/types';

import { vaultDb } from '../../test-utils/node-db';

jest.mock('@/backup/backup-files', () => ({ writeLocalCopy: jest.fn(() => Promise.resolve()) }));
const write = jest.mocked(writeLocalCopy);
const dek = Buffer.alloc(32, 1);
let raw: Db;

beforeEach(async () => {
  jest.useFakeTimers();
  write.mockClear();
  raw = await vaultDb();
});
afterEach(async () => {
  await stopAutoBackup();
  jest.useRealTimers();
});

test('a burst of changes saves one local copy, 10 s after the last change', async () => {
  const db = startAutoBackup(raw, dek);
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('a', '1')");
  jest.advanceTimersByTime(9_000);
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('b', '1')");
  jest.advanceTimersByTime(9_000);
  expect(write).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(raw, dek);
});

test('reads and transactions pass through; only writes schedule a copy', async () => {
  const db = startAutoBackup(raw, dek);
  await db.withTransactionAsync(async () => {
    await db.execAsync("INSERT INTO settings (key, value) VALUES ('x', '1');");
  });
  expect(await db.getFirstAsync('SELECT value FROM settings')).toEqual({ value: '1' });
  expect(await db.getAllAsync('SELECT key FROM settings')).toHaveLength(1);
  await jest.advanceTimersByTimeAsync(20_000);
  expect(write).not.toHaveBeenCalled();
  await db.closeAsync();
});

test('after a burst of changes, afterChange runs too', async () => {
  const after = jest.fn(() => Promise.resolve());
  const db = startAutoBackup(raw, dek, after);
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('a', '1')");
  await jest.advanceTimersByTimeAsync(10_000);
  expect(after).toHaveBeenCalledWith(raw);
});

test('locking writes a pending copy straight away; a failed copy is not fatal', async () => {
  write.mockRejectedValueOnce(new Error('disk'));
  const db = startAutoBackup(raw, dek);
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('a', '1')");
  await stopAutoBackup();
  expect(write).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(20_000);
  expect(write).toHaveBeenCalledTimes(1);
});

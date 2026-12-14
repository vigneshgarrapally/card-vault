import { Buffer } from 'react-native-quick-crypto';

import { createVaultKeys, WrongSecretError } from '@/crypto/key-wrap';
import { BadBackupError, openBackup, readBackupHeader, sealBackup } from '@/backup/format';

const fast = { N: 2 ** 10, r: 8, p: 1 };
const PW = 'a long family phrase';
const DUMP = { schema: 3, tables: { cards: [{ id: 'c1', number: '4111111111111111' }] } };
const WHEN = new Date('2026-12-02T10:00:00Z');

async function sealed() {
  const { keys, dek, recoveryKey } = await createVaultKeys(PW, fast);
  return { text: sealBackup(dek, keys, DUMP, WHEN), dek, recoveryKey };
}

test('the master password opens a backup and returns the data and the data key', async () => {
  const { text, dek } = await sealed();
  const opened = await openBackup(readBackupHeader(text), { password: PW });
  expect(opened.data).toEqual(DUMP);
  expect(opened.dek.equals(dek)).toBe(true);
});

test('the recovery key opens a backup without the password', async () => {
  const { text, recoveryKey } = await sealed();
  const opened = await openBackup(readBackupHeader(text), { recoveryKey });
  expect(opened.data).toEqual(DUMP);
});

test('a wrong password or key fails cleanly', async () => {
  const { text } = await sealed();
  const header = readBackupHeader(text);
  await expect(openBackup(header, { password: 'wrong' })).rejects.toThrow(WrongSecretError);
  await expect(openBackup(header, { recoveryKey: 'nope' })).rejects.toThrow(WrongSecretError);
});

test('the header holds no data in the clear and says when it was made', async () => {
  const { text } = await sealed();
  expect(text).not.toContain('4111111111111111');
  expect(readBackupHeader(text).created_at).toBe(WHEN.toISOString());
});

test('a tampered body is rejected', async () => {
  const { text } = await sealed();
  const file = JSON.parse(text) as { body: { ct: string } };
  const ct = Buffer.from(file.body.ct, 'base64');
  ct[0] = (ct[0] ?? 0) ^ 1;
  file.body.ct = ct.toString('base64');
  await expect(
    openBackup(readBackupHeader(JSON.stringify(file)), { password: PW }),
  ).rejects.toThrow(BadBackupError);
});

test('a file that is not a backup, or from a newer app, is unusable', () => {
  expect(() => readBackupHeader('hello')).toThrow(BadBackupError);
  expect(() => readBackupHeader('{"format":"other"}')).toThrow(BadBackupError);
  expect(() =>
    readBackupHeader(JSON.stringify({ format: 'card-vault-backup', version: 2 })),
  ).toThrow(BadBackupError);
});

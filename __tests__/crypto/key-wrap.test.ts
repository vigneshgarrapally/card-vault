import {
  changePassword,
  createVaultKeys,
  parseVaultKeys,
  unlockWithPassword,
  unlockWithRecoveryKey,
  WrongSecretError,
} from '@/crypto/key-wrap';

const fast = { N: 2 ** 10, r: 8, p: 1 };
const PW = 'a long family phrase';

test('password and recovery key both unwrap the same data key', async () => {
  const { keys, dek, recoveryKey } = await createVaultKeys(PW, fast);
  expect(dek).toHaveLength(32);
  expect((await unlockWithPassword(keys, PW)).equals(dek)).toBe(true);
  expect((await unlockWithRecoveryKey(keys, recoveryKey)).equals(dek)).toBe(true);
});

test('recovery key works however it is typed', async () => {
  const { keys, dek, recoveryKey } = await createVaultKeys(PW, fast);
  const typed = recoveryKey.toLowerCase().replace(/-/g, ' ');
  expect((await unlockWithRecoveryKey(keys, typed)).equals(dek)).toBe(true);
});

test('wrong password and wrong recovery key fail cleanly', async () => {
  const { keys } = await createVaultKeys(PW, fast);
  await expect(unlockWithPassword(keys, 'wrong')).rejects.toThrow(WrongSecretError);
  await expect(unlockWithRecoveryKey(keys, 'not a key')).rejects.toThrow(WrongSecretError);
  await expect(unlockWithRecoveryKey(keys, '0000-0000-0000-0000-0000-0000')).rejects.toThrow(
    WrongSecretError,
  );
});

test('stored keys hold no secrets and survive JSON', async () => {
  const { keys, dek, recoveryKey } = await createVaultKeys(PW, fast);
  const json = JSON.stringify(keys);
  expect(json).not.toContain(PW);
  expect(json).not.toContain(recoveryKey);
  expect(json).not.toContain(dek.toString('base64'));
  const parsed = parseVaultKeys(JSON.parse(json));
  expect((await unlockWithPassword(parsed, PW)).equals(dek)).toBe(true);
});

test('parse rejects malformed input', () => {
  expect(() => parseVaultKeys({ version: 1 })).toThrow();
});

test('changing the password re-wraps only the data key', async () => {
  const { keys, dek, recoveryKey } = await createVaultKeys(PW, fast);
  const next = await changePassword(keys, dek, 'new family phrase');
  expect((await unlockWithPassword(next, 'new family phrase')).equals(dek)).toBe(true);
  await expect(unlockWithPassword(next, PW)).rejects.toThrow(WrongSecretError);
  expect((await unlockWithRecoveryKey(next, recoveryKey)).equals(dek)).toBe(true);
  expect(next.pw.salt).not.toBe(keys.pw.salt);
});

test('defaults to the spec scrypt params', async () => {
  const { keys } = await createVaultKeys(PW);
  expect(keys.kdf).toEqual({ N: 2 ** 17, r: 8, p: 1 });
});

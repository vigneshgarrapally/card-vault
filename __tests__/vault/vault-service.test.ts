import { Buffer } from 'react-native-quick-crypto';

import {
  deleteFingerprintKey,
  readFingerprintKey,
  saveFingerprintKey,
} from '@/vault/fingerprint-key';
import { applyDump } from '@/backup/vault-data';
import { unlockWithPassword } from '@/crypto/key-wrap';
import {
  changeMasterPassword,
  checkPassword,
  confirmByFingerprint,
  createVault,
  createVaultFromBackup,
  isFingerprintOn,
  turnOffFingerprint,
  turnOnFingerprint,
  unlock,
  unlockWithFingerprint,
} from '@/vault/vault-service';
import type { VaultFile } from '@/vault/vault-file';

let mockStored: VaultFile | null = null;
jest.mock('@/vault/vault-file', () => ({
  readVaultFile: () => Promise.resolve(mockStored),
  writeVaultFile: (v: VaultFile) => {
    mockStored = structuredClone(v);
    return Promise.resolve();
  },
}));

const mockMeta = new Map<string, string>();
const mockOpenKeys: string[] = [];
jest.mock('@/db/open-db', () => ({
  deleteVaultDb: () => Promise.resolve(),
  openVaultDb: (dek: { toString: (enc: string) => string }) => {
    mockOpenKeys.push(dek.toString('hex'));
    return Promise.resolve({
      runAsync: (_sql: string, k: string, v: string) => Promise.resolve(mockMeta.set(k, v)),
      closeAsync: () => Promise.resolve(),
    });
  },
}));

jest.mock('@/backup/vault-data', () => ({ applyDump: jest.fn(() => Promise.resolve()) }));

jest.mock('@/vault/fingerprint-key', () => ({
  saveFingerprintKey: jest.fn(() => Promise.resolve(true)),
  readFingerprintKey: jest.fn(),
  deleteFingerprintKey: jest.fn(() => Promise.resolve()),
}));

const PW = 'a long family phrase';

beforeEach(() => {
  jest.clearAllMocks();
  mockStored = null;
  mockMeta.clear();
  mockOpenKeys.length = 0;
  jest.useRealTimers();
});

test('create writes vault.json, opens the DB and keeps the recovery key inside it', async () => {
  const { recoveryKey, dek } = await createVault(PW);
  expect(mockStored?.failedAttempts).toBe(0);
  expect(mockMeta.get('recovery_key')).toBe(recoveryKey);
  expect(mockOpenKeys).toEqual([dek.toString('hex')]);
});

test('create refuses to overwrite an existing vault', async () => {
  await createVault(PW);
  await expect(createVault(PW)).rejects.toThrow('already exists');
});

test('password and recovery key both open the same database', async () => {
  const { recoveryKey } = await createVault(PW);
  expect((await unlock({ password: PW })).ok).toBe(true);
  expect((await unlock({ recoveryKey })).ok).toBe(true);
  expect(new Set(mockOpenKeys).size).toBe(1);
});

test('wrong password fails without opening the database', async () => {
  await createVault(PW);
  mockOpenKeys.length = 0;
  expect(await unlock({ password: 'nope' })).toEqual({ ok: false, reason: 'wrong', retryAt: 0 });
  expect(mockOpenKeys).toEqual([]);
  expect(mockStored?.failedAttempts).toBe(1);
});

test('five failures lock for 30 s, then success resets the counter', async () => {
  await createVault(PW);
  jest.useFakeTimers({ now: 1_000_000 });
  for (let i = 0; i < 4; i++) await unlock({ password: 'nope' });
  expect(await unlock({ password: 'nope' })).toEqual({
    ok: false,
    reason: 'wrong',
    retryAt: 1_030_000,
  });
  // Even the right password is refused while locked out.
  expect(await unlock({ password: PW })).toEqual({
    ok: false,
    reason: 'locked',
    retryAt: 1_030_000,
  });
  jest.setSystemTime(1_030_000);
  expect((await unlock({ password: PW })).ok).toBe(true);
  expect(mockStored).toMatchObject({ failedAttempts: 0, lockedUntil: 0 });
});

test('unlock without a vault is an error', async () => {
  await expect(unlock({ password: PW })).rejects.toThrow('No vault');
});

test('a damaged vault.json is an error, not a wrong password', async () => {
  await createVault(PW);
  if (!mockStored) throw new Error('no vault');
  mockStored = { ...mockStored, keys: { ...mockStored.keys, kdf: { N: 3, r: 8, p: 1 } } };
  await expect(unlock({ password: PW })).rejects.toThrow();
  expect(mockStored.failedAttempts).toBe(0);
});

describe('fingerprint', () => {
  test('off by default; no vault means off', async () => {
    expect(await isFingerprintOn()).toBe(false);
    await createVault(PW);
    expect(await isFingerprintOn()).toBe(false);
  });

  test('turning it on stores the DEK and sets the flag', async () => {
    const { dek } = await createVault(PW);
    expect(await turnOnFingerprint(dek)).toBe(true);
    expect(saveFingerprintKey).toHaveBeenCalledWith(dek);
    expect(await isFingerprintOn()).toBe(true);
  });

  test('a cancelled prompt leaves it off', async () => {
    const { dek } = await createVault(PW);
    jest.mocked(saveFingerprintKey).mockResolvedValueOnce(false);
    expect(await turnOnFingerprint(dek)).toBe(false);
    expect(await isFingerprintOn()).toBe(false);
  });

  test('turning it on needs a vault', async () => {
    await expect(turnOnFingerprint(Buffer.alloc(32))).rejects.toThrow('No vault');
  });

  test('unlock opens the DB with the stored DEK and hands the key to the session', async () => {
    const { dek } = await createVault(PW);
    const copy = Buffer.from(dek);
    jest.mocked(readFingerprintKey).mockResolvedValueOnce(copy);
    expect(await unlockWithFingerprint()).toMatchObject({ ok: true, dek: copy });
    expect(mockOpenKeys.at(-1)).toBe(dek.toString('hex'));
  });

  test('a cancelled prompt does not count as a failure', async () => {
    await createVault(PW);
    jest.mocked(readFingerprintKey).mockResolvedValueOnce('cancelled');
    expect(await unlockWithFingerprint()).toEqual({ ok: false, reason: 'cancelled' });
    expect(mockStored?.failedAttempts).toBe(0);
  });

  test('a new enrolled fingerprint turns it off and falls back to the password', async () => {
    const { dek } = await createVault(PW);
    await turnOnFingerprint(dek);
    jest.mocked(readFingerprintKey).mockResolvedValueOnce('gone');
    expect(await unlockWithFingerprint()).toEqual({ ok: false, reason: 'changed' });
    expect(deleteFingerprintKey).toHaveBeenCalled();
    expect(await isFingerprintOn()).toBe(false);
  });

  test('gone with no vault file still reports changed', async () => {
    jest.mocked(readFingerprintKey).mockResolvedValueOnce('gone');
    expect(await unlockWithFingerprint()).toEqual({ ok: false, reason: 'changed' });
  });
});

describe('fresh check while unlocked', () => {
  test('the right password passes without opening the database again', async () => {
    await createVault(PW);
    mockOpenKeys.length = 0;
    expect(await checkPassword(PW)).toEqual({ ok: true });
    expect(mockOpenKeys).toEqual([]);
  });

  test('a wrong password counts towards the lockout', async () => {
    await createVault(PW);
    expect(await checkPassword('nope')).toEqual({ ok: false, reason: 'wrong', retryAt: 0 });
    expect(mockStored?.failedAttempts).toBe(1);
  });

  test('fingerprint off asks for the password', async () => {
    await createVault(PW);
    expect(await confirmByFingerprint()).toBe('password');
    expect(readFingerprintKey).not.toHaveBeenCalled();
  });

  test('fingerprint passes, and the key read back is zeroed', async () => {
    const { dek } = await createVault(PW);
    await turnOnFingerprint(dek);
    const copy = Buffer.from(dek);
    jest.mocked(readFingerprintKey).mockResolvedValueOnce(copy);
    expect(await confirmByFingerprint()).toBe('ok');
    expect(readFingerprintKey).toHaveBeenCalledWith('Confirm it’s you');
    expect(copy.every((b) => b === 0)).toBe(true);
  });

  test('cancel stays cancelled; a new enrolled fingerprint falls back to the password', async () => {
    const { dek } = await createVault(PW);
    await turnOnFingerprint(dek);
    jest.mocked(readFingerprintKey).mockResolvedValueOnce('cancelled');
    expect(await confirmByFingerprint()).toBe('cancelled');
    jest.mocked(readFingerprintKey).mockResolvedValueOnce('gone');
    expect(await confirmByFingerprint()).toBe('password');
    expect(await isFingerprintOn()).toBe(false);
  });
});

describe('change master password', () => {
  test('the new password opens the same data key; the old one and the recovery key change as expected', async () => {
    const { dek, recoveryKey } = await createVault(PW);
    expect(await changeMasterPassword(dek, PW, 'a brand new family phrase')).toEqual({ ok: true });
    expect((await unlock({ password: 'a brand new family phrase' })).ok).toBe(true);
    expect((await unlock({ password: PW })).ok).toBe(false);
    expect((await unlock({ recoveryKey })).ok).toBe(true);
    if (!mockStored) throw new Error('no vault');
    expect(
      (await unlockWithPassword(mockStored.keys, 'a brand new family phrase')).equals(dek),
    ).toBe(true);
  });

  test('a wrong current password changes nothing and counts as a failure', async () => {
    const { dek } = await createVault(PW);
    const before = mockStored?.keys;
    expect(await changeMasterPassword(dek, 'nope', 'a brand new family phrase')).toMatchObject({
      ok: false,
      reason: 'wrong',
    });
    expect(mockStored?.keys).toEqual(before);
    expect(mockStored?.failedAttempts).toBe(1);
  });
});

test('turning fingerprint off deletes the key and clears the flag', async () => {
  const { dek } = await createVault(PW);
  await turnOnFingerprint(dek);
  await turnOffFingerprint();
  expect(deleteFingerprintKey).toHaveBeenCalled();
  expect(await isFingerprintOn()).toBe(false);
});

describe('vault from a backup (new phone)', () => {
  const dump = {
    schema: 3,
    tables: {
      people: [],
      banks: [],
      accounts: [],
      cards: [],
      gift_brands: [],
      gift_cards: [],
      bill_payments: [],
    },
    settings: [],
    recovery_key: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF',
  };

  test('takes the backup’s keys and recovery key, then fills the database', async () => {
    const made = await createVault(PW);
    const { keys } = mockStored ?? { keys: null };
    if (!keys) throw new Error('no vault');
    mockStored = null;
    mockMeta.clear();
    const opened = await createVaultFromBackup(keys, made.dek, dump);
    expect(opened.ok).toBe(true);
    expect(applyDump).toHaveBeenCalledWith(opened.db, dump, 'replace');
    expect(mockMeta.get('recovery_key')).toBe(dump.recovery_key);
    expect(mockStored).toMatchObject({ keys, failedAttempts: 0, fingerprint: false });
    expect((await unlock({ password: PW })).ok).toBe(true);
  });

  test('refused when a vault exists; a backup without a recovery key leaves meta alone', async () => {
    const made = await createVault(PW);
    const keys = mockStored?.keys;
    if (!keys) throw new Error('no vault');
    await expect(createVaultFromBackup(keys, made.dek, dump)).rejects.toThrow('already exists');
    mockStored = null;
    mockMeta.clear();
    await createVaultFromBackup(keys, made.dek, { ...dump, recovery_key: null });
    expect(mockMeta.has('recovery_key')).toBe(false);
  });
});

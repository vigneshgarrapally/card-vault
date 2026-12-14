import type { SQLiteDatabase } from 'expo-sqlite';
import type { Buffer } from 'react-native-quick-crypto';

import { applyDump, type VaultDump } from '@/backup/vault-data';
import {
  changePassword,
  createVaultKeys,
  unlockWithPassword,
  unlockWithRecoveryKey,
  type VaultKeys,
  WrongSecretError,
} from '@/crypto/key-wrap';
import { deleteVaultDb, openVaultDb } from '@/db/open-db';

import { deleteFingerprintKey, readFingerprintKey, saveFingerprintKey } from './fingerprint-key';
import { lockoutMs } from './lockout';
import { readVaultFile, writeVaultFile } from './vault-file';

type Secret = { password: string } | { recoveryKey: string };
/** The session keeps `dek` while unlocked (backups, password change) and zeroes it on lock. */
interface Opened {
  ok: true;
  db: SQLiteDatabase;
  dek: Buffer;
}
export type UnlockResult = Opened | { ok: false; reason: 'wrong' | 'locked'; retryAt: number };

/** Open the DB; the key is zeroed if that fails, else handed to the caller. */
async function openWith(dek: Buffer): Promise<Opened> {
  try {
    return { ok: true, db: await openVaultDb(dek), dek };
  } catch (e) {
    dek.fill(0);
    throw e;
  }
}

/**
 * New vault: keys → empty encrypted DB → vault.json last, so a crash before the end
 * leaves no vault.json and setup simply starts again.
 * The caller gets the DEK only to store the fingerprint copy, and must zero it after.
 */
export async function createVault(
  password: string,
): Promise<{ db: SQLiteDatabase; recoveryKey: string; dek: Buffer }> {
  if (await readVaultFile()) throw new Error('A vault already exists');
  const { keys, dek, recoveryKey } = await createVaultKeys(password);
  await deleteVaultDb();
  const db = await openVaultDb(dek);
  // Kept inside the encrypted DB so Settings can show it again after a fresh check.
  await db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?)', 'recovery_key', recoveryKey);
  await writeVaultFile({ keys, failedAttempts: 0, lockedUntil: 0, fingerprint: false });
  return { db, recoveryKey, dek };
}

interface Failure {
  ok: false;
  reason: 'wrong' | 'locked';
  retryAt: number;
}

/** Check a secret against vault.json, counting failures towards the lockout. */
async function verify(secret: Secret): Promise<{ ok: true; dek: Buffer } | Failure> {
  const vault = await readVaultFile();
  if (!vault) throw new Error('No vault on this phone');
  const now = Date.now();
  if (now < vault.lockedUntil) return { ok: false, reason: 'locked', retryAt: vault.lockedUntil };

  let dek: Buffer;
  try {
    dek =
      'password' in secret
        ? await unlockWithPassword(vault.keys, secret.password)
        : await unlockWithRecoveryKey(vault.keys, secret.recoveryKey);
  } catch (e) {
    if (!(e instanceof WrongSecretError)) throw e;
    const failedAttempts = vault.failedAttempts + 1;
    const wait = lockoutMs(failedAttempts);
    const lockedUntil = wait ? now + wait : 0;
    await writeVaultFile({ ...vault, failedAttempts, lockedUntil });
    return { ok: false, reason: 'wrong', retryAt: lockedUntil };
  }

  if (vault.failedAttempts || vault.lockedUntil) {
    await writeVaultFile({ ...vault, failedAttempts: 0, lockedUntil: 0 });
  }
  return { ok: true, dek };
}

export async function unlock(secret: Secret): Promise<UnlockResult> {
  const r = await verify(secret);
  return r.ok ? openWith(r.dek) : r;
}

/** Fresh check before showing a secret while unlocked, when fingerprint is off. */
export async function checkPassword(password: string): Promise<{ ok: true } | Failure> {
  const r = await verify({ password });
  if (!r.ok) return r;
  r.dek.fill(0);
  return { ok: true };
}

export async function isFingerprintOn(): Promise<boolean> {
  return (await readVaultFile())?.fingerprint ?? false;
}

/** Store a fingerprint-locked copy of the DEK (shows the system prompt). False if cancelled. */
export async function turnOnFingerprint(dek: Buffer): Promise<boolean> {
  const vault = await readVaultFile();
  if (!vault) throw new Error('No vault on this phone');
  if (!(await saveFingerprintKey(dek))) return false;
  await writeVaultFile({ ...vault, fingerprint: true });
  return true;
}

export type FingerprintResult = Opened | { ok: false; reason: 'cancelled' | 'changed' };

export async function unlockWithFingerprint(): Promise<FingerprintResult> {
  const dek = await readFingerprintKey();
  if (dek === 'cancelled') return { ok: false, reason: 'cancelled' };
  if (dek === 'gone') {
    await turnOffFingerprint(); // a new fingerprint was enrolled: the Keystore key is gone
    return { ok: false, reason: 'changed' };
  }
  return openWith(dek);
}

/**
 * Fresh check before showing a secret. Reads the Keystore-bound key rather than a bare
 * biometric prompt, so a fingerprint enrolled after setup cannot pass it.
 * 'password': fingerprint is off (or was just invalidated), ask for the master password.
 */
export async function confirmByFingerprint(): Promise<'ok' | 'cancelled' | 'password'> {
  if (!(await isFingerprintOn())) return 'password';
  const dek = await readFingerprintKey('Confirm it’s you');
  if (dek === 'cancelled') return 'cancelled';
  if (dek === 'gone') {
    await turnOffFingerprint(); // a new fingerprint was enrolled: the Keystore key is gone
    return 'password';
  }
  dek.fill(0);
  return 'ok';
}

/** Also used when a newly enrolled fingerprint wiped the Keystore key: fall back to the password. */
export async function turnOffFingerprint(): Promise<void> {
  await deleteFingerprintKey();
  const vault = await readVaultFile();
  if (vault) await writeVaultFile({ ...vault, fingerprint: false });
}

/** Check the current password (it counts towards the lockout), then re-wrap the data key. */
export async function changeMasterPassword(
  dek: Buffer,
  current: string,
  next: string,
): Promise<{ ok: true } | Failure> {
  const r = await checkPassword(current);
  if (!r.ok) return r;
  const vault = await readVaultFile();
  if (!vault) throw new Error('No vault on this phone');
  await writeVaultFile({ ...vault, keys: await changePassword(vault.keys, dek, next) });
  return { ok: true };
}

/**
 * New phone or reinstall: the vault takes the backup's keys, so its master password and
 * recovery key work as before. vault.json is written last, as in createVault.
 */
export async function createVaultFromBackup(
  keys: VaultKeys,
  dek: Buffer,
  dump: VaultDump,
): Promise<Opened> {
  if (await readVaultFile()) throw new Error('A vault already exists');
  await deleteVaultDb();
  const opened = await openWith(dek);
  await applyDump(opened.db, dump, 'replace');
  if (dump.recovery_key) {
    await opened.db.runAsync(
      'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
      'recovery_key',
      dump.recovery_key,
    );
  }
  await writeVaultFile({ keys, failedAttempts: 0, lockedUntil: 0, fingerprint: false });
  return opened;
}

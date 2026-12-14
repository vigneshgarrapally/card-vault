import { Directory, File, Paths } from 'expo-file-system';
import type { Buffer } from 'react-native-quick-crypto';

import type { Db } from '@/db/types';
import { whilePicking } from '@/vault/auto-lock';
import { readVaultFile } from '@/vault/vault-file';

import { type BackupHeader, openBackup, readBackupHeader, sealBackup, type Secret } from './format';
import { applyDump, countDump, dumpVault, parseDump, type VaultDump } from './vault-data';

const KEEP = 7;
const LAST_EXPORT = 'last_export';

const EXT = '.tijori';

/** Whole vault → .tijori text, under the phone's current password and recovery key. */
export async function makeBackup(db: Db, dek: Buffer, now = new Date()) {
  const vault = await readVaultFile();
  if (!vault) throw new Error('No vault on this phone');
  const dump = await dumpVault(db);
  return { text: sealBackup(dek, vault.keys, dump, now), counts: countDump(dump) };
}

const localDir = () => new Directory(Paths.document, 'backups');

/** Copies on this phone, newest first. Names sort by time: copy_2026-12-06T10-00-00-000Z. */
export function listLocalCopies(): File[] {
  const dir = localDir();
  if (!dir.exists) return [];
  return dir
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith(EXT))
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** The time a local copy was made, from its name. */
export const localCopyDate = (f: File) =>
  new Date(
    f.name
      .slice('copy_'.length, -EXT.length)
      .replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, 'T$1:$2:$3.$4Z'),
  );

export async function writeLocalCopy(db: Db, dek: Buffer): Promise<void> {
  const dir = localDir();
  if (!dir.exists) dir.create();
  const now = new Date();
  const { text } = await makeBackup(db, dek, now);
  const name = `copy_${now.toISOString().replace(/[:.]/g, '-')}${EXT}`;
  await new File(dir, name).write(text);
  for (const old of listLocalCopies().slice(KEEP)) old.delete();
}

export const exportName = (d: Date) => `Tijori_${d.toISOString().slice(0, 10)}${EXT}`;

/**
 * Save a backup into a folder the user picks (Storage Access Framework). Null if cancelled.
 * On a failed write the partial file is removed, so no half backup is left behind.
 */
export async function exportBackup(db: Db, dek: Buffer) {
  let folder: Directory;
  try {
    folder = await whilePicking(() => Directory.pickDirectoryAsync());
  } catch {
    return null; // picker closed
  }
  const now = new Date();
  const { text, counts } = await makeBackup(db, dek, now);
  const file = folder.createFile(exportName(now), 'application/octet-stream');
  try {
    await file.write(text);
  } catch (e) {
    if (file.exists) file.delete();
    throw e;
  }
  await db.runAsync(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
    LAST_EXPORT,
    now.toISOString(),
  );
  return { name: file.name, counts };
}

export async function lastExport(db: Db): Promise<Date | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    LAST_EXPORT,
  );
  return row ? new Date(row.value) : null;
}

/** Pick a .tijori file with the system picker. Null if cancelled. */
export async function pickBackupFile(): Promise<File | null> {
  const r = await whilePicking(() => File.pickFileAsync());
  return r.canceled ? null : r.result;
}

/** Throws BadBackupError when the picked file isn't a backup this app can open. */
export const readBackupFile = async (f: File) => readBackupHeader(await f.text());

/**
 * Decrypt and check a backup. Throws WrongSecretError or BadBackupError.
 * The caller owns the returned data key: zero it, or make it the new vault's.
 */
export async function unlockBackup(header: BackupHeader, secret: Secret) {
  const { dek, data } = await openBackup(header, secret);
  try {
    const dump = parseDump(data);
    return { createdAt: new Date(header.created_at), keys: header.keys, dek, dump };
  } catch (e) {
    dek.fill(0);
    throw e;
  }
}

/** Restore into the open vault: a local copy of what's there now first, so it can be undone. */
export async function restoreInto(db: Db, dek: Buffer, dump: VaultDump, mode: 'replace' | 'merge') {
  await writeLocalCopy(db, dek);
  await applyDump(db, dump, mode);
}

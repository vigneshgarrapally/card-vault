import * as SQLite from 'expo-sqlite';
import type { Buffer } from 'react-native-quick-crypto';

import { writeLocalCopy } from '@/backup/backup-files';

import { migrate } from './migrate';

const DB_NAME = 'vault.db';

/** Open the SQLCipher database with the data key and bring the schema up to date. */
export async function openVaultDb(dek: Buffer): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  try {
    // Raw 32-byte key as a hex blob literal: SQLCipher skips its own KDF for it.
    await db.execAsync(`PRAGMA key = "x'${dek.toString('hex')}'";`);
    await db.execAsync('PRAGMA foreign_keys = ON;');
    await migrate(db, () => writeLocalCopy(db, dek));
    return db;
  } catch (e) {
    await db.closeAsync();
    throw e;
  }
}

/** Only for a half-finished setup: a DB file left with no vault.json can never be opened. */
export const deleteVaultDb = () => SQLite.deleteDatabaseAsync(DB_NAME).catch(() => undefined);

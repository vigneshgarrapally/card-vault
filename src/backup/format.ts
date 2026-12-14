import QuickCrypto, { Buffer } from 'react-native-quick-crypto';
import { z } from 'zod';

import { open, seal } from '@/crypto/aead';
import {
  parseVaultKeys,
  unlockWithPassword,
  unlockWithRecoveryKey,
  type VaultKeys,
} from '@/crypto/key-wrap';

/** The file can't be used: not a backup, damaged, or made by a newer app. */
export class BadBackupError extends Error {
  override readonly name = 'BadBackupError';
}

const b64 = z.base64();
const sealedSchema = z.object({ iv: b64, ct: b64, tag: b64 });
const headerSchema = z.object({
  format: z.literal('card-vault-backup'),
  version: z.literal(1),
  created_at: z.iso.datetime(),
  // The vault's own wraps of its data key (scrypt params, salts): no secrets.
  keys: z.unknown().transform(parseVaultKeys),
  bk: sealedSchema, // the backup key, sealed under the data key
  body: sealedSchema, // the data, sealed under the backup key
});
export type BackupHeader = z.output<typeof headerSchema>;
export type Secret = { password: string } | { recoveryKey: string };

/**
 * .tijori file: one JSON object. Password or recovery key → data key → backup key → data.
 * A fresh random backup key per file.
 */
export function sealBackup(dek: Buffer, keys: VaultKeys, data: unknown, createdAt: Date): string {
  const bk = QuickCrypto.randomBytes(32);
  try {
    return JSON.stringify({
      format: 'card-vault-backup',
      version: 1,
      created_at: createdAt.toISOString(),
      keys,
      bk: seal(dek, bk),
      body: seal(bk, Buffer.from(JSON.stringify(data), 'utf8')),
    });
  } finally {
    bk.fill(0);
  }
}

export function readBackupHeader(text: string): BackupHeader {
  try {
    return headerSchema.parse(JSON.parse(text));
  } catch {
    throw new BadBackupError('Not a backup this app can open');
  }
}

/** Throws WrongSecretError for a wrong password or key, BadBackupError for a damaged body. */
export async function openBackup(
  header: BackupHeader,
  secret: Secret,
): Promise<{ dek: Buffer; data: unknown }> {
  const dek =
    'password' in secret
      ? await unlockWithPassword(header.keys, secret.password)
      : await unlockWithRecoveryKey(header.keys, secret.recoveryKey);
  try {
    const bk = open(dek, header.bk);
    const plain = open(bk, header.body);
    bk.fill(0);
    return { dek, data: JSON.parse(plain.toString('utf8')) as unknown };
  } catch {
    // The key was right, so the body itself is damaged (or not JSON).
    dek.fill(0);
    throw new BadBackupError('Damaged');
  }
}

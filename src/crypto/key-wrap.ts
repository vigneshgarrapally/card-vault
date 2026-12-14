import QuickCrypto, { Buffer } from 'react-native-quick-crypto';
import { z } from 'zod';

import { open, seal } from './aead';
import { DEFAULT_KDF, deriveKey, type KdfParams } from './kdf';
import { generateRecoveryKey, normalizeRecoveryKey } from './recovery-key';

const b64 = z.base64();
const wrapSchema = z.object({
  salt: b64,
  wrapped: z.object({ iv: b64, ct: b64, tag: b64 }),
});
const vaultKeysSchema = z.object({
  version: z.literal(1),
  kdf: z.object({
    N: z.number().int().positive(),
    r: z.number().int().positive(),
    p: z.number().int().positive(),
  }),
  pw: wrapSchema,
  rk: wrapSchema,
});

/** The data key wrapped under the password and under the recovery key. Holds no secrets. */
export type VaultKeys = z.infer<typeof vaultKeysSchema>;
type Wrap = VaultKeys['pw'];

export class WrongSecretError extends Error {
  override readonly name = 'WrongSecretError';
}

export const parseVaultKeys = (raw: unknown): VaultKeys => vaultKeysSchema.parse(raw);

async function wrap(secret: string, dek: Buffer, kdf: KdfParams): Promise<Wrap> {
  const salt = QuickCrypto.randomBytes(16);
  return { salt: salt.toString('base64'), wrapped: seal(await deriveKey(secret, salt, kdf), dek) };
}

async function unwrap(secret: string, w: Wrap, kdf: KdfParams): Promise<Buffer> {
  const kek = await deriveKey(secret, Buffer.from(w.salt, 'base64'), kdf);
  try {
    return open(kek, w.wrapped);
  } catch {
    // open() only throws DecryptError: a wrong secret or a damaged file look the same.
    throw new WrongSecretError('Wrong password or key');
  }
}

export async function createVaultKeys(
  password: string,
  kdf: KdfParams = DEFAULT_KDF,
): Promise<{ keys: VaultKeys; dek: Buffer; recoveryKey: string }> {
  const dek = QuickCrypto.randomBytes(32);
  const recoveryKey = generateRecoveryKey();
  const [pw, rk] = await Promise.all([wrap(password, dek, kdf), wrap(recoveryKey, dek, kdf)]);
  return { keys: { version: 1, kdf, pw, rk }, dek, recoveryKey };
}

export const unlockWithPassword = (keys: VaultKeys, password: string) =>
  unwrap(password, keys.pw, keys.kdf);

export function unlockWithRecoveryKey(keys: VaultKeys, typed: string): Promise<Buffer> {
  const key = normalizeRecoveryKey(typed);
  if (!key) return Promise.reject(new WrongSecretError('Not a recovery key'));
  return unwrap(key, keys.rk, keys.kdf);
}

/** New password = new salt + new wrap of the same data key. Data is not re-encrypted. */
export async function changePassword(
  keys: VaultKeys,
  dek: Buffer,
  newPassword: string,
): Promise<VaultKeys> {
  return { ...keys, pw: await wrap(newPassword, dek, keys.kdf) };
}

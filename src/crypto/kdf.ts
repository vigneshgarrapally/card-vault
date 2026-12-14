import QuickCrypto, { type Buffer } from 'react-native-quick-crypto';

export interface KdfParams {
  N: number;
  r: number;
  p: number;
}

export const DEFAULT_KDF: KdfParams = { N: 2 ** 17, r: 8, p: 1 };

/** scrypt → 32-byte key. Runs on quick-crypto's native thread, not the JS thread. */
export function deriveKey(
  secret: string,
  salt: Buffer,
  { N, r, p }: KdfParams = DEFAULT_KDF,
): Promise<Buffer> {
  // scrypt needs 128·N·r bytes; give it twice that so the default 32 MB cap doesn't reject N=2¹⁷.
  const maxmem = 256 * N * r;
  return new Promise((resolve, reject) => {
    QuickCrypto.scrypt(secret, salt, 32, { N, r, p, maxmem }, (err, key) => {
      if (key) resolve(key);
      else reject(err ?? new Error('scrypt failed'));
    });
  });
}

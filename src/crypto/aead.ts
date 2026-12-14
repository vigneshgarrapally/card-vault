import QuickCrypto, { Buffer } from 'react-native-quick-crypto';

/** AES-256-GCM output, base64 fields so it can live in JSON. */
export interface Sealed {
  iv: string;
  ct: string;
  tag: string;
}

export class DecryptError extends Error {
  override readonly name = 'DecryptError';
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

export function seal(key: Buffer, plain: Buffer): Sealed {
  const iv = QuickCrypto.randomBytes(IV_BYTES);
  const cipher = QuickCrypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return {
    iv: iv.toString('base64'),
    ct: ct.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

/** Throws DecryptError for a wrong key or any tampering; never returns partial data. */
export function open(key: Buffer, sealed: Sealed): Buffer {
  const iv = Buffer.from(sealed.iv, 'base64');
  const tag = Buffer.from(sealed.tag, 'base64');
  // GCM accepts truncated tags; insist on the full 16 bytes so a short tag can't weaken the check.
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new DecryptError('Bad header');
  try {
    const decipher = QuickCrypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(sealed.ct, 'base64')), decipher.final()]);
  } catch {
    throw new DecryptError('Decryption failed');
  }
}

import QuickCrypto from 'react-native-quick-crypto';

// Crockford base32: no I, L, O, U, so the key is easy to read back off paper.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 24; // 24 × 5 bits = 120 bits
const VALID = /^[0-9A-HJKMNP-TV-Z]{24}$/;

const group = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-');

export function generateRecoveryKey(): string {
  // 256 is a multiple of 32, so `byte & 31` is unbiased.
  const chars = Array.from(QuickCrypto.randomBytes(LENGTH), (b) => ALPHABET.charAt(b & 31));
  return group(chars.join(''));
}

/** Canonical form (`XXXX-XXXX-…`) of what the user typed, or null if it can't be a key. */
export function normalizeRecoveryKey(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!VALID.test(s)) return null;
  return group(s);
}

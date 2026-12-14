import { Buffer } from 'react-native-quick-crypto';

import { DecryptError, open, seal } from '@/crypto/aead';

const key = Buffer.alloc(32, 7);
const plain = Buffer.from('4111 1111 1111 1111');

test('seal then open returns the original', () => {
  expect(open(key, seal(key, plain)).equals(plain)).toBe(true);
});

test('each seal uses a fresh IV', () => {
  expect(seal(key, plain).iv).not.toBe(seal(key, plain).iv);
});

test('wrong key fails cleanly', () => {
  expect(() => open(Buffer.alloc(32, 8), seal(key, plain))).toThrow(DecryptError);
});

test.each(['ct', 'tag', 'iv'] as const)('tampered %s is rejected', (field) => {
  const sealed = seal(key, plain);
  const bytes = Buffer.from(sealed[field], 'base64');
  bytes[0] = (bytes[0] ?? 0) ^ 1;
  expect(() => open(key, { ...sealed, [field]: bytes.toString('base64') })).toThrow(DecryptError);
});

test('a truncated tag is rejected', () => {
  const sealed = seal(key, plain);
  const short = Buffer.from(sealed.tag, 'base64').subarray(0, 4).toString('base64');
  expect(() => open(key, { ...sealed, tag: short })).toThrow(DecryptError);
});

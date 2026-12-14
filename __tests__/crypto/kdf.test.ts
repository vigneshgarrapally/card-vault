import QuickCrypto, { Buffer } from 'react-native-quick-crypto';

import { DEFAULT_KDF, deriveKey } from '@/crypto/kdf';

const fast = { N: 2 ** 10, r: 8, p: 1 };
const salt = Buffer.alloc(16, 1);

test('derives a stable 32-byte key', async () => {
  const a = await deriveKey('a long family phrase', salt, fast);
  const b = await deriveKey('a long family phrase', salt, fast);
  expect(a).toHaveLength(32);
  expect(a.equals(b)).toBe(true);
});

test('a different salt or secret gives a different key', async () => {
  const base = await deriveKey('a long family phrase', salt, fast);
  expect(base.equals(await deriveKey('a long family phrase', Buffer.alloc(16, 2), fast))).toBe(
    false,
  );
  expect(base.equals(await deriveKey('another phrase', salt, fast))).toBe(false);
});

test('default params are the spec values and work', async () => {
  expect(DEFAULT_KDF).toEqual({ N: 2 ** 17, r: 8, p: 1 });
  await expect(deriveKey('a long family phrase', salt)).resolves.toHaveLength(32);
});

test('invalid params reject instead of returning a key', async () => {
  await expect(deriveKey('x', salt, { N: 3, r: 8, p: 1 })).rejects.toThrow();
});

test.each([
  ['an error', new Error('native failure')],
  ['no key and no error', null],
])('rejects when scrypt calls back with %s', async (_label, err) => {
  const spy = jest.spyOn(QuickCrypto, 'scrypt').mockImplementation((...args: unknown[]) => {
    const cb = args.at(-1) as (e: Error | null, key?: Buffer) => void;
    cb(err);
  });
  await expect(deriveKey('x', salt, fast)).rejects.toThrow(err?.message ?? 'scrypt failed');
  spy.mockRestore();
});

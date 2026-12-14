import { generateRecoveryKey, normalizeRecoveryKey } from '@/crypto/recovery-key';

const FORMAT = /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/;

test('is 6 groups of 4 from the 32-char alphabet', () => {
  for (let i = 0; i < 50; i++) expect(generateRecoveryKey()).toMatch(FORMAT);
});

test('keys do not repeat', () => {
  const keys = new Set(Array.from({ length: 200 }, generateRecoveryKey));
  expect(keys.size).toBe(200);
});

test('normalizes how people type it back', () => {
  const key = generateRecoveryKey();
  expect(normalizeRecoveryKey(key.toLowerCase().replace(/-/g, ' '))).toBe(key);
  expect(normalizeRecoveryKey(' ab12cd34ef56gh78jk90mn12 ')).toBe('AB12-CD34-EF56-GH78-JK90-MN12');
});

test('maps look-alike letters O, I, L to digits', () => {
  expect(normalizeRecoveryKey('OOOO-IIII-LLLL-0000-1111-2222')).toBe(
    '0000-1111-1111-0000-1111-2222',
  );
});

test.each(['', 'ABCD', 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ0U', 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345'])(
  'rejects %p',
  (input) => {
    expect(normalizeRecoveryKey(input)).toBeNull();
  },
);

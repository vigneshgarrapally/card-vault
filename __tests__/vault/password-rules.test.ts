import { checkNewPassword } from '@/vault/password-rules';

test.each([
  ['', '', 'Use at least 8 characters'],
  ['short', 'short', 'Use at least 8 characters'],
  ['a long family phrase', 'a long family phrase.', 'The two passwords don’t match'],
  ['a long family phrase', 'a long family phrase', null],
])('%p / %p → %p', (pw, confirm, expected) => {
  expect(checkNewPassword(pw, confirm)).toBe(expected);
});

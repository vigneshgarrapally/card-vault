import { shouldLock } from '@/vault/auto-lock';

test.each([
  [null, 1_000_000, 60_000, false],
  [1_000_000, 1_059_999, 60_000, false],
  [1_000_000, 1_060_000, 60_000, true],
  [1_000_000, 1_000_000, 0, true],
])('left at %p, back at %p, delay %p → lock %p', (leftAt, now, delay, expected) => {
  expect(shouldLock(leftAt, now, delay)).toBe(expected);
});

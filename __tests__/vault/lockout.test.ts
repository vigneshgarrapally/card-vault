import { lockoutMs } from '@/vault/lockout';

test.each([
  [0, 0],
  [4, 0],
  [5, 30_000],
  [6, 60_000],
  [7, 120_000],
])('%i failures → %i ms', (failed, ms) => {
  expect(lockoutMs(failed)).toBe(ms);
});

test('stays finite however many failures', () => {
  expect(Number.isFinite(lockoutMs(5000))).toBe(true);
  expect(lockoutMs(5000)).toBe(lockoutMs(25));
});

import { unlockMessage } from '@/vault/unlock-message';

const NOW = 1_000_000;

test.each([
  ['password', 'wrong', 0, 'Wrong password.'],
  ['recovery', 'wrong', 0, 'Wrong recovery key.'],
  ['password', 'wrong', NOW + 30_000, 'Wrong password. Try again in 30 s.'],
  ['password', 'locked', NOW + 29_001, 'Too many wrong tries. Try again in 30 s.'],
  ['password', 'locked', NOW + 240_000, 'Too many wrong tries. Try again in 4 min.'],
  ['password', 'locked', NOW, 'Try again now.'],
] as const)('%s / %s / retryAt %i → %p', (mode, reason, retryAt, text) => {
  expect(unlockMessage(mode, reason, retryAt, NOW)).toBe(text);
});

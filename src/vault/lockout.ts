const FREE_ATTEMPTS = 5;
const BASE_MS = 30_000;
// Cap the doubling so the timestamp stays a finite, JSON-safe number (2^20 × 30 s ≈ 1 year).
const MAX_DOUBLINGS = 20;

/** Wait after `failedAttempts` wrong secrets: none for the first 4, then 30 s doubling. */
export function lockoutMs(failedAttempts: number): number {
  if (failedAttempts < FREE_ATTEMPTS) return 0;
  return BASE_MS * 2 ** Math.min(failedAttempts - FREE_ATTEMPTS, MAX_DOUBLINGS);
}

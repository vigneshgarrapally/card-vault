/** True when the app was left at `leftAt` and has been away at least `delayMs`. */
export function shouldLock(leftAt: number | null, now: number, delayMs: number): boolean {
  return leftAt !== null && now - leftAt >= delayMs;
}

const PICKER_GRACE_MS = 2 * 60_000;
let pickingUntil = 0;

/**
 * Runs a system picker Tijori opened (export folder, backup file, print). Android sends the app to
 * the background for it; that doesn't count as leaving, for up to 2 minutes.
 */
export async function whilePicking<T>(open: () => Promise<T>): Promise<T> {
  pickingUntil = Date.now() + PICKER_GRACE_MS;
  try {
    return await open();
  } finally {
    pickingUntil = 0;
  }
}

/** How long the app may stay away before locking: the chosen delay, or longer for an open picker. */
export const lockDelayNow = (chosenMs: number, now: number) =>
  Math.max(chosenMs, pickingUntil - now);

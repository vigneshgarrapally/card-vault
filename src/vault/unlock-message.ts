/** Copy shown under the Unlock field after a failed try. */
export function unlockMessage(
  mode: 'password' | 'recovery',
  reason: 'wrong' | 'locked',
  retryAt: number,
  now: number,
): string {
  const wait = Math.ceil((retryAt - now) / 1000);
  const what = mode === 'password' ? 'password' : 'recovery key';
  if (reason === 'locked' || wait > 0) {
    if (wait <= 0) return 'Try again now.';
    const span = wait < 120 ? `${String(wait)} s` : `${String(Math.ceil(wait / 60))} min`;
    return reason === 'locked'
      ? `Too many wrong tries. Try again in ${span}.`
      : `Wrong ${what}. Try again in ${span}.`;
  }
  return `Wrong ${what}.`;
}

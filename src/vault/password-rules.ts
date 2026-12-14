const MIN_LENGTH = 8;

/** Error message for the Create vault form, or null when the password is acceptable. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_LENGTH) return `Use at least ${String(MIN_LENGTH)} characters`;
  if (password !== confirm) return 'The two passwords don’t match';
  return null;
}

import { create } from 'zustand';

import { confirmByFingerprint } from './vault-service';

/** Set while the master-password prompt is open; called with the outcome. */
export const usePasswordPrompt = create<{ resolve: ((ok: boolean) => void) | null }>()(() => ({
  resolve: null,
}));

export function closePasswordPrompt(ok: boolean): void {
  const { resolve } = usePasswordPrompt.getState();
  usePasswordPrompt.setState({ resolve: null });
  resolve?.(ok);
}

/**
 * Ask again before a secret is shown or copied, even while unlocked: the fingerprint, or the
 * master password when fingerprint is off. Resolves true only when the check passed.
 */
export async function freshCheck(): Promise<boolean> {
  const r = await confirmByFingerprint();
  if (r !== 'password') return r === 'ok';
  closePasswordPrompt(false); // a prompt already open loses to the new request
  return new Promise((resolve) => {
    usePasswordPrompt.setState({ resolve });
  });
}

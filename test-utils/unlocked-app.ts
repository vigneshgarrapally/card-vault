import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';

import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';

import { vaultDb } from './node-db';
import { renderApp } from './render-app';

/** An empty migrated vault. Seed it with the fixtures, then `open` the app unlocked on it. */
export const unlockedVault = (): Promise<Db> => vaultDb();

/** Start the app (it opens on Unlock, as vault.json is mocked), unlock with `db`, go to `url`. */
export async function open(db: Db, url?: Parameters<typeof router.push>[0]) {
  useSession.setState({ status: 'checking', db: null, newRecoveryKey: null });
  await renderApp('/');
  await screen.findByText('Locked');
  await act(() => {
    useSession.setState({ status: 'unlocked', db });
  });
  await screen.findByRole('header', { name: 'Banks' });
  if (url) {
    await act(() => {
      router.push(url);
    });
  }
  return screen;
}

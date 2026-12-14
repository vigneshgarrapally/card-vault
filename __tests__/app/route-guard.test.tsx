import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';

import { homeFor } from '@/vault/home-route';
import { useSession } from '@/vault/session';

import { vaultDb } from '../../test-utils/node-db';
import { expectWallet, renderApp } from '../../test-utils/render-app';

let mockVault: object | null = {};
jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(mockVault) }));
jest.mock('@/vault/vault-service', () => ({ isFingerprintOn: () => Promise.resolve(false) }));
jest.mock('@/vault/fingerprint-key', () => ({ canUseFingerprint: () => Promise.resolve(false) }));

beforeEach(() => {
  mockVault = {};
  useSession.setState({ status: 'checking', db: null, newRecoveryKey: null });
});

test.each([
  ['new', '/setup'],
  ['locked', '/unlock'],
  ['unlocked', '/'],
] as const)('home for %s is %s', (status, route) => {
  expect(homeFor(status)).toBe(route);
});

test.each(['/', '/setup', '/setup/recovery'])('locked: %s shows Unlock', async (url) => {
  await renderApp(url);
  expect(await screen.findByText('Locked')).toBeOnTheScreen();
});

test('the phone scenario: create → wallet → lock → Back stays on Unlock', async () => {
  mockVault = null;
  await renderApp('/setup');
  await screen.findByText('Create your vault');
  // Vault created and wallet opened: history now holds the setup screens.
  const db = await vaultDb();
  await act(() => {
    useSession.setState({ status: 'unlocked', db });
  });
  await expectWallet();
  await act(() => {
    useSession.setState({ status: 'locked', db: null });
  });
  expect(await screen.findByText('Locked')).toBeOnTheScreen();
  for (let i = 0; i < 3; i++) {
    await act(() => {
      if (router.canGoBack()) router.back();
    });
    expect(await screen.findByText('Locked')).toBeOnTheScreen();
  }
});

test('locked: pushing the wallet route still shows Unlock', async () => {
  await renderApp('/unlock');
  await screen.findByText('Locked');
  await act(() => {
    router.push('/');
  });
  expect(await screen.findByText('Locked')).toBeOnTheScreen();
});

test.each(['/', '/unlock'])('no vault: %s shows Create vault', async (url) => {
  mockVault = null;
  await renderApp(url);
  expect(await screen.findByText('Create your vault')).toBeOnTheScreen();
});

test.each(['/unlock', '/setup'] as const)('unlocked: %s shows the wallet', async (url) => {
  await renderApp(url);
  await screen.findByText('Locked');
  const db = await vaultDb();
  await act(() => {
    useSession.setState({ status: 'unlocked', db });
  });
  await act(() => {
    router.replace(url);
  });
  await expectWallet();
});

test('new vault: Back to Create vault returns to the recovery key', async () => {
  mockVault = null;
  await renderApp('/setup');
  await screen.findByText('Create your vault');
  await act(() => {
    useSession.setState({ newRecoveryKey: 'AB12-CD34-EF56-GH78-JK90-MN12' });
  });
  expect(await screen.findByText('Save your recovery key')).toBeOnTheScreen();
});

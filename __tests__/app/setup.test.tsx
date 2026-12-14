import { fireEvent, screen } from 'expo-router/testing-library';
import { Buffer } from 'react-native-quick-crypto';

import { copyAndClearLater } from '@/lib/clipboard';
import { printRecoveryKey } from '@/lib/print-recovery-key';
import { canUseFingerprint } from '@/vault/fingerprint-key';
import { useSession } from '@/vault/session';
import { createVault, turnOnFingerprint } from '@/vault/vault-service';

import { vaultDb } from '../../test-utils/node-db';
import { expectWallet, renderApp } from '../../test-utils/render-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(null) }));
jest.mock('@/vault/fingerprint-key', () => ({
  canUseFingerprint: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('@/vault/vault-service', () => ({
  createVault: jest.fn(),
  turnOnFingerprint: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('@/lib/clipboard', () => ({
  copyAndClearLater: jest.fn(() => Promise.resolve()),
  clearCopiedIfOurs: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/print-recovery-key', () => ({
  printRecoveryKey: jest.fn(() => Promise.resolve()),
}));

const KEY = 'AB12-CD34-EF56-GH78-JK90-MN12';
const PW = 'a long family phrase';
let dek: Buffer;

beforeEach(async () => {
  jest.clearAllMocks();
  useSession.setState({ status: 'checking', db: null, newRecoveryKey: null });
  dek = Buffer.alloc(32, 5);
  jest
    .mocked(createVault)
    .mockResolvedValue({ db: (await vaultDb()) as never, recoveryKey: KEY, dek });
});

async function fillPasswords(pw: string, confirm: string) {
  await fireEvent.changeText(screen.getByLabelText('Master password'), pw);
  await fireEvent.changeText(screen.getByLabelText('Type it again'), confirm);
  await fireEvent.press(screen.getByRole('button', { name: 'Next: recovery key' }));
}

test('no vault opens Create vault', async () => {
  await renderApp();
  expect(await screen.findByText('Create your vault')).toBeOnTheScreen();
  expect(screen.getByText('Step 1 of 2')).toBeOnTheScreen();
});

test('rejects a short or mismatched password without creating anything', async () => {
  await renderApp();
  await screen.findByText('Create your vault');
  await fillPasswords('short', 'short');
  expect(screen.getByText('Use at least 8 characters')).toBeOnTheScreen();
  await fillPasswords(PW, `${PW}!`);
  expect(screen.getByText('The two passwords don’t match')).toBeOnTheScreen();
  expect(createVault).not.toHaveBeenCalled();
});

test('creates the vault, turns on fingerprint, keeps the key in the session, shows the recovery key', async () => {
  await renderApp();
  await screen.findByText('Create your vault');
  await fillPasswords(PW, PW);
  expect(await screen.findByText('Save your recovery key')).toBeOnTheScreen();
  expect(createVault).toHaveBeenCalledWith(PW);
  expect(turnOnFingerprint).toHaveBeenCalled();
  expect(useSession.getState().dek).toBe(dek); // zeroed on lock
  for (const g of KEY.split('-')) expect(screen.getByText(g)).toBeOnTheScreen();
});

test('fingerprint unticked: not turned on', async () => {
  await renderApp();
  await screen.findByText('Create your vault');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Also unlock with fingerprint' }));
  await fillPasswords(PW, PW);
  await screen.findByText('Save your recovery key');
  expect(turnOnFingerprint).not.toHaveBeenCalled();
});

test('no fingerprint hardware: the option is hidden', async () => {
  jest.mocked(canUseFingerprint).mockResolvedValueOnce(false);
  await renderApp();
  await screen.findByText('Create your vault');
  expect(screen.queryByLabelText('Also unlock with fingerprint')).toBeNull();
});

test('a failed create shows an error and stays put', async () => {
  jest.mocked(createVault).mockRejectedValueOnce(new Error('disk full'));
  await renderApp();
  await screen.findByText('Create your vault');
  await fillPasswords(PW, PW);
  expect(await screen.findByText('Couldn’t create the vault. Try again.')).toBeOnTheScreen();
});

test('recovery screen: copy, print, and the wallet opens only after the box is ticked', async () => {
  await renderApp();
  await screen.findByText('Create your vault');
  await fillPasswords(PW, PW);
  await screen.findByText('Save your recovery key');

  await fireEvent.press(screen.getByRole('button', { name: 'Copy key' }));
  expect(copyAndClearLater).toHaveBeenCalledWith(KEY);
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Save as PDF to print' }));
  expect(printRecoveryKey).toHaveBeenCalledWith(KEY);

  const open = screen.getByRole('button', { name: 'Open my wallet' });
  expect(open).toBeDisabled();
  await fireEvent.press(
    screen.getByRole('checkbox', { name: 'I’ve stored it somewhere off this phone' }),
  );
  await fireEvent.press(open);
  expect(useSession.getState()).toMatchObject({ status: 'unlocked', newRecoveryKey: null });
  await expectWallet();
});

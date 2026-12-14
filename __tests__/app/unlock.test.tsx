import { fireEvent, screen } from 'expo-router/testing-library';
import { Buffer } from 'react-native-quick-crypto';

import { useSession } from '@/vault/session';
import { isFingerprintOn, unlock, unlockWithFingerprint } from '@/vault/vault-service';

import { vaultDb } from '../../test-utils/node-db';
import { expectWallet, renderApp } from '../../test-utils/render-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/vault-service', () => ({
  unlock: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
  unlockWithFingerprint: jest.fn(),
}));

let db: never;

beforeEach(async () => {
  db = (await vaultDb()) as never;
  jest.clearAllMocks();
  useSession.setState({ status: 'checking', db: null, newRecoveryKey: null, lostDraft: null });
});

async function enter(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
  await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
}

test('a vault on the phone opens Unlock', async () => {
  await renderApp();
  expect(await screen.findByText('Locked')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Use fingerprint' })).toBeNull();
});

test('wrong password shows why and clears the field', async () => {
  jest.mocked(unlock).mockResolvedValueOnce({ ok: false, reason: 'wrong', retryAt: 0 });
  await renderApp();
  await screen.findByText('Locked');
  await enter('Master password', 'nope');
  expect(await screen.findByText('Wrong password.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Master password')).toHaveDisplayValue('');
});

test('right password opens the wallet', async () => {
  jest.mocked(unlock).mockResolvedValueOnce({ ok: true, db, dek: Buffer.alloc(32) });
  await renderApp();
  await screen.findByText('Locked');
  await enter('Master password', 'a long family phrase');
  expect(unlock).toHaveBeenCalledWith({ password: 'a long family phrase' });
  await expectWallet();
  expect(useSession.getState().status).toBe('unlocked');
});

test('the recovery key link switches the field, and back', async () => {
  jest.mocked(unlock).mockResolvedValueOnce({ ok: false, reason: 'wrong', retryAt: 0 });
  await renderApp();
  await screen.findByText('Locked');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Forgot the password? Use your recovery key' }),
  );
  await enter('Recovery key', 'ab12 cd34 ef56 gh78 jk90 mn12');
  expect(unlock).toHaveBeenCalledWith({ recoveryKey: 'ab12 cd34 ef56 gh78 jk90 mn12' });
  expect(await screen.findByText('Wrong recovery key.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Use the master password instead' }));
  expect(screen.getByLabelText('Master password')).toBeOnTheScreen();
  expect(screen.queryByText('Wrong recovery key.')).toBeNull();
});

test('a partial recovery key is explained and not counted as a try', async () => {
  await renderApp();
  await screen.findByText('Locked');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Forgot the password? Use your recovery key' }),
  );
  await enter('Recovery key', 'AB12');
  expect(
    screen.getByText('That’s not a full recovery key. It’s 6 groups of 4 letters and numbers.'),
  ).toBeOnTheScreen();
  expect(unlock).not.toHaveBeenCalled();
});

describe('fingerprint on', () => {
  beforeEach(() => {
    jest.mocked(isFingerprintOn).mockResolvedValue(true);
  });

  test('unlocks', async () => {
    jest
      .mocked(unlockWithFingerprint)
      .mockResolvedValueOnce({ ok: true, db, dek: Buffer.alloc(32) });
    await renderApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Use fingerprint' }));
    await expectWallet();
  });

  test('cancelled prompt changes nothing', async () => {
    jest.mocked(unlockWithFingerprint).mockResolvedValueOnce({ ok: false, reason: 'cancelled' });
    await renderApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Use fingerprint' }));
    expect(screen.getByRole('button', { name: 'Use fingerprint' })).toBeOnTheScreen();
    expect(useSession.getState().status).toBe('locked');
  });

  test('new fingerprint enrolled: hides the button and asks for the password', async () => {
    jest.mocked(unlockWithFingerprint).mockResolvedValueOnce({ ok: false, reason: 'changed' });
    await renderApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Use fingerprint' }));
    expect(
      await screen.findByText(/Fingerprints on this phone changed, so fingerprint unlock is off/),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Use fingerprint' })).toBeNull();
  });
});

test('a lockout counts down on the Unlock button', async () => {
  jest.mocked(unlock).mockResolvedValueOnce({
    ok: false,
    reason: 'locked',
    retryAt: Date.now() + 30_000,
  });
  await renderApp();
  await screen.findByText('Locked');
  await enter('Master password', 'nope');
  await fireEvent.changeText(screen.getByLabelText('Master password'), 'again');
  expect(await screen.findByRole('button', { name: /^Unlock in 0:(30|29)$/ })).toBeDisabled();
});

test('a draft lost to the lock is mentioned once', async () => {
  await renderApp();
  await screen.findByText('Locked');
  useSession.setState({ lostDraft: 'card' });
  expect(
    await screen.findByText(/The vault locked while you were adding a card/),
  ).toBeOnTheScreen();
});

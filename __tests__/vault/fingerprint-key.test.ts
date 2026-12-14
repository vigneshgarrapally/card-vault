import * as SecureStore from 'expo-secure-store';
import { Buffer } from 'react-native-quick-crypto';

import {
  canUseFingerprint,
  deleteFingerprintKey,
  readFingerprintKey,
  saveFingerprintKey,
} from '@/vault/fingerprint-key';

jest.mock('expo-secure-store', () => ({
  canUseBiometricAuthentication: jest.fn(() => true),
  setItemAsync: jest.fn(() => Promise.resolve()),
  getItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
const store = jest.mocked(SecureStore);
const dek = Buffer.alloc(32, 9);
const AUTH = expect.objectContaining({ requireAuthentication: true }) as unknown;

test('availability comes from secure-store', async () => {
  await expect(canUseFingerprint()).resolves.toBe(true);
});

test('save stores the DEK behind authentication', async () => {
  await expect(saveFingerprintKey(dek)).resolves.toBe(true);
  expect(store.setItemAsync).toHaveBeenCalledWith('cardvault.dek', dek.toString('hex'), AUTH);
});

test('save reports a cancelled prompt as false', async () => {
  store.setItemAsync.mockRejectedValueOnce(new Error('cancelled'));
  await expect(saveFingerprintKey(dek)).resolves.toBe(false);
});

test('read returns the DEK', async () => {
  store.getItemAsync.mockResolvedValueOnce(dek.toString('hex'));
  const got = await readFingerprintKey();
  expect(Buffer.isBuffer(got) && got.equals(dek)).toBe(true);
  expect(store.getItemAsync).toHaveBeenCalledWith('cardvault.dek', AUTH);
});

test('read maps null (key invalidated by a new fingerprint) to gone', async () => {
  store.getItemAsync.mockResolvedValueOnce(null);
  await expect(readFingerprintKey()).resolves.toBe('gone');
});

test('read maps a failed prompt to cancelled', async () => {
  store.getItemAsync.mockRejectedValueOnce(new Error('dismissed'));
  await expect(readFingerprintKey()).resolves.toBe('cancelled');
});

test('delete uses the same keychain options', async () => {
  await deleteFingerprintKey();
  expect(store.deleteItemAsync).toHaveBeenCalledWith('cardvault.dek', AUTH);
});

test('read can show its own prompt text, same Keystore entry', async () => {
  store.getItemAsync.mockResolvedValueOnce(null);
  await readFingerprintKey('Confirm it’s you');
  expect(store.getItemAsync).toHaveBeenCalledWith('cardvault.dek', AUTH);
  expect(store.getItemAsync).toHaveBeenCalledWith(
    'cardvault.dek',
    expect.objectContaining({ authenticationPrompt: 'Confirm it’s you' }),
  );
});

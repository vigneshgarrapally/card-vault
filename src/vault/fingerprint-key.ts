import * as SecureStore from 'expo-secure-store';
import { Buffer } from 'react-native-quick-crypto';

const KEY = 'cardvault.dek';
// Same options on every call: secure-store picks the Keystore alias from requireAuthentication.
const OPTIONS: SecureStore.SecureStoreOptions = {
  requireAuthentication: true,
  authenticationPrompt: 'Unlock Tijori',
};

/** Hardware present and at least one strong biometric enrolled. */
export const canUseFingerprint = (): Promise<boolean> =>
  Promise.resolve(SecureStore.canUseBiometricAuthentication());

/** Shows the system prompt. False if the user cancels or the prompt fails. */
export async function saveFingerprintKey(dek: Buffer): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(KEY, dek.toString('hex'), OPTIONS);
    return true;
  } catch {
    return false;
  }
}

/**
 * Shows the system prompt.
 * 'gone': the Keystore key was invalidated (new fingerprint enrolled) or deleted — secure-store returns null then.
 * 'cancelled': the prompt was dismissed, failed or locked out — secure-store throws then.
 */
export async function readFingerprintKey(
  prompt = 'Unlock Tijori',
): Promise<Buffer | 'gone' | 'cancelled'> {
  let hex: string | null;
  try {
    hex = await SecureStore.getItemAsync(KEY, { ...OPTIONS, authenticationPrompt: prompt });
  } catch {
    return 'cancelled';
  }
  return hex === null ? 'gone' : Buffer.from(hex, 'hex');
}

export const deleteFingerprintKey = (): Promise<void> => SecureStore.deleteItemAsync(KEY, OPTIONS);

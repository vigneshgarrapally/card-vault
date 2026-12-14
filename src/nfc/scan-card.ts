import NfcManager, { NfcTech } from 'react-native-nfc-manager';

import { CardBlockedError, CardReadError, readEmvCard, type CardRead } from './emv';

export type ScanResult =
  | { ok: true; card: CardRead }
  | { ok: false; reason: 'unsupported' | 'off' | 'cancelled' }
  /** detail: what went wrong, with the command trace (status words only, never card data). */
  | { ok: false; reason: 'failed' | 'blocked'; detail: string };

let started = false;

/** Wait for a card held to the phone and read it. Resolves when read, failed or stopped. */
export async function scanCard(): Promise<ScanResult> {
  if (!(await NfcManager.isSupported(NfcTech.IsoDep))) return { ok: false, reason: 'unsupported' };
  if (!started) {
    await NfcManager.start();
    started = true;
  }
  if (!(await NfcManager.isEnabled())) return { ok: false, reason: 'off' };
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep);
  } catch {
    return { ok: false, reason: 'cancelled' }; // stopScan() rejects the pending request
  }
  try {
    return {
      ok: true,
      card: await readEmvCard((apdu) => NfcManager.isoDepHandler.transceive(apdu)),
    };
  } catch (e) {
    // Not a payment card, moved away too soon, a step the card refused…
    const detail =
      e instanceof CardReadError
        ? `${e.message}. ${e.trace}`
        : e instanceof Error
          ? e.message
          : 'Unknown error';
    console.warn(`[nfc] ${detail}`); // safe: steps and status words only
    return { ok: false, reason: e instanceof CardBlockedError ? 'blocked' : 'failed', detail };
  } finally {
    await stopScan();
  }
}

export const stopScan = () => NfcManager.cancelTechnologyRequest().catch(() => undefined);

export const openNfcSettings = () => NfcManager.goToNfcSetting();

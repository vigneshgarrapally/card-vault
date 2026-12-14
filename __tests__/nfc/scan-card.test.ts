import NfcManager from 'react-native-nfc-manager';

import { CardBlockedError, CardReadError, readEmvCard } from '@/nfc/emv';
import { openNfcSettings, scanCard, stopScan } from '@/nfc/scan-card';

jest.mock('@/nfc/emv', () => ({
  ...jest.requireActual<object>('@/nfc/emv'),
  readEmvCard: jest.fn(),
}));

type Fns =
  | 'isSupported'
  | 'start'
  | 'isEnabled'
  | 'requestTechnology'
  | 'cancelTechnologyRequest'
  | 'goToNfcSetting';
// Plain mock fields (not methods), so expect(nfc.x) reads naturally.
const nfc = NfcManager as unknown as Record<Fns, jest.Mock> & {
  isoDepHandler: { transceive: jest.Mock };
};
const card = { number: '4111111111111111', expiry_month: 3, expiry_year: 2029, name: null };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

test('reads a card through IsoDep, then releases NFC', async () => {
  jest.mocked(readEmvCard).mockImplementationOnce(async (t) => {
    await t([0x00]);
    return card;
  });
  expect(await scanCard()).toEqual({ ok: true, card });
  expect(nfc.requestTechnology).toHaveBeenCalledWith('IsoDep');
  expect(nfc.isoDepHandler.transceive).toHaveBeenCalledWith([0x00]);
  expect(nfc.cancelTechnologyRequest).toHaveBeenCalled();
  // NFC is started once per app run
  jest.mocked(readEmvCard).mockResolvedValueOnce(card);
  await scanCard();
  expect(nfc.start).toHaveBeenCalledTimes(1);
});

test('no NFC, NFC off, stopped, or an unreadable card', async () => {
  nfc.isSupported.mockResolvedValueOnce(false);
  expect(await scanCard()).toEqual({ ok: false, reason: 'unsupported' });
  nfc.isEnabled.mockResolvedValueOnce(false);
  expect(await scanCard()).toEqual({ ok: false, reason: 'off' });
  nfc.requestTechnology.mockRejectedValueOnce(new Error('cancelled'));
  expect(await scanCard()).toEqual({ ok: false, reason: 'cancelled' });
  jest.mocked(readEmvCard).mockRejectedValueOnce(new Error('Tag was lost.'));
  expect(await scanCard()).toEqual({ ok: false, reason: 'failed', detail: 'Tag was lost.' });
  const refused = new CardReadError('Card refused');
  refused.trace = 'SELECT PPSE 9000 · GPO(4) 6985';
  jest.mocked(readEmvCard).mockRejectedValueOnce(refused);
  expect(await scanCard()).toMatchObject({
    reason: 'failed',
    detail: 'Card refused. SELECT PPSE 9000 · GPO(4) 6985',
  });
  const blocked = new CardBlockedError('Card blocks phone reads');
  blocked.trace = 'GPO(0) 6985';
  jest.mocked(readEmvCard).mockRejectedValueOnce(blocked);
  expect(await scanCard()).toEqual({
    ok: false,
    reason: 'blocked',
    detail: 'Card blocks phone reads. GPO(0) 6985',
  });
  jest.mocked(readEmvCard).mockRejectedValueOnce('odd');
  expect(await scanCard()).toMatchObject({ detail: 'Unknown error' });
  expect(nfc.cancelTechnologyRequest).toHaveBeenCalled();
});

test('stop ignores "nothing to cancel"; settings opens the system NFC page', async () => {
  nfc.cancelTechnologyRequest.mockRejectedValueOnce(new Error('no request'));
  await expect(stopScan()).resolves.toBeUndefined();
  await openNfcSettings();
  expect(nfc.goToNfcSetting).toHaveBeenCalled();
});

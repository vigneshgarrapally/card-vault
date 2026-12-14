// The native NFC module doesn't exist under Jest. Tests that care set their own results.
export const NfcTech = { IsoDep: 'IsoDep' };

export default {
  isSupported: jest.fn(() => Promise.resolve(true)),
  start: jest.fn(() => Promise.resolve()),
  isEnabled: jest.fn(() => Promise.resolve(true)),
  requestTechnology: jest.fn(() => Promise.resolve('IsoDep')),
  cancelTechnologyRequest: jest.fn(() => Promise.resolve()),
  goToNfcSetting: jest.fn(() => Promise.resolve(true)),
  isoDepHandler: { transceive: jest.fn(() => Promise.resolve([0x90, 0x00])) },
};

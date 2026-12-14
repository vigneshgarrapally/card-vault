import { fireEvent, screen } from 'expo-router/testing-library';

import type { Db } from '@/db/types';
import { openNfcSettings, scanCard } from '@/nfc/scan-card';

import { addCard } from '../../test-utils/fixtures';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/nfc/scan-card', () => ({
  scanCard: jest.fn(),
  stopScan: jest.fn(() => Promise.resolve()),
  openNfcSettings: jest.fn(() => Promise.resolve(true)),
}));

let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  db = await unlockedVault();
});

const tap = async () => {
  await fireEvent.press(await screen.findByRole('button', { name: 'Tap card to fill' }));
};

test('a read card fills number, expiry and name', async () => {
  jest.mocked(scanCard).mockResolvedValueOnce({
    ok: true,
    card: { number: '4111111111111111', expiry_month: 3, expiry_year: 2029, name: 'TEST PERSON' },
  });
  await open(db, '/card/edit');
  await tap();
  expect(await screen.findByDisplayValue('4111 1111 1111 1111')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('03/29')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('TEST PERSON')).toBeOnTheScreen();
  expect(
    screen.getByText('Card read. Check the details, then fill in the rest.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Tap your card')).toBeNull();
});

test('an unreadable card can be tried again', async () => {
  jest
    .mocked(scanCard)
    .mockResolvedValueOnce({ ok: false, reason: 'failed', detail: 'Card refused. GPO(4) 6985' })
    .mockResolvedValueOnce({
      ok: true,
      card: { number: '5555555555554444', expiry_month: 1, expiry_year: 2030, name: null },
    });
  await open(db, '/card/edit');
  await tap();
  expect(await screen.findByText(/Couldn’t read this card/)).toBeOnTheScreen();
  expect(screen.getByText('Card refused. GPO(4) 6985')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByDisplayValue('5555 5555 5555 4444')).toBeOnTheScreen();
  expect(scanCard).toHaveBeenCalledTimes(2);
});

test('a card that blocks phone reads says to type it in', async () => {
  jest.mocked(scanCard).mockResolvedValueOnce({
    ok: false,
    reason: 'blocked',
    detail: 'Card blocks phone reads. GPO(0) 6985',
  });
  await open(db, '/card/edit');
  await tap();
  expect(await screen.findByText(/doesn’t let phones read it/)).toBeOnTheScreen();
  expect(screen.getByText('Card blocks phone reads. GPO(0) 6985')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});

test('NFC off offers the settings; cancel closes', async () => {
  jest.mocked(scanCard).mockResolvedValueOnce({ ok: false, reason: 'off' });
  await open(db, '/card/edit');
  await tap();
  await fireEvent.press(await screen.findByRole('button', { name: 'Open NFC settings' }));
  expect(openNfcSettings).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText('Tap your card')).toBeNull();
});

test('a phone without NFC says so; a stopped scan just closes', async () => {
  jest.mocked(scanCard).mockResolvedValueOnce({ ok: false, reason: 'unsupported' });
  await open(db, '/card/edit');
  await tap();
  expect(await screen.findByText(/This phone has no NFC/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  jest.mocked(scanCard).mockResolvedValueOnce({ ok: false, reason: 'cancelled' });
  await tap();
  expect(screen.queryByText('Tap your card')).toBeNull();
});

test('editing a card has no tap-to-fill', async () => {
  const { id } = await addCard(db);
  await open(db, { pathname: '/card/edit', params: { id } });
  expect(await screen.findByRole('header', { name: 'Edit card' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Tap card to fill' })).toBeNull();
});

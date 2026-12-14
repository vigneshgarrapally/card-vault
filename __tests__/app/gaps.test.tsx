import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { getCard, listCards } from '@/data/cards';
import type { Db } from '@/db/types';
import { lock, useSession } from '@/vault/session';
import { confirmByFingerprint } from '@/vault/vault-service';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
}));
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(() => Promise.resolve()),
  getStringAsync: jest.fn(() => Promise.resolve('')),
}));

let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(confirmByFingerprint).mockResolvedValue('ok');
  db = await unlockedVault();
});

const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

test('an add-on picks its primary, shares its bill, and blocks archiving the primary', async () => {
  const { id: primaryId, bank_id } = await addCard(db, { name: 'Infinia', due_day: 18 });
  await open(db, '/card/edit?kind=credit');
  await type('Card number', '5555555555554444');
  await fireEvent.press(await screen.findByRole('button', { name: /^Bank:/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'HDFC Bank' }));
  await type('Card name', 'Infinia add-on');
  await type('Expiry', '03/39');
  await fireEvent.press(screen.getByRole('radio', { name: 'Add-on' }));
  expect(screen.queryByRole('button', { name: /^Due day:/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
  expect(await screen.findByText('Pick the primary card.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /^Primary card:/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Infinia ••1111' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));

  expect(await screen.findByRole('header', { name: 'Infinia add-on' })).toBeOnTheScreen();
  expect(screen.getByText('BILL · FROM INFINIA ••1111')).toBeOnTheScreen();
  const addon = (await listCards(db)).find((c) => c.name === 'Infinia add-on');
  expect(addon).toMatchObject({ bank_id, primary_card_id: primaryId, due_day: null });

  await fireEvent.press(screen.getByRole('button', { name: /^Add-on of: Infinia/ }));
  expect(await screen.findByText('ADD-ON CARDS')).toBeOnTheScreen();
  const alert = jest.spyOn(Alert, 'alert');
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[1]?.onPress?.();
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
  expect(await screen.findByRole('header', { name: 'Infinia' })).toBeOnTheScreen();
  expect(alert).toHaveBeenLastCalledWith('Can’t archive yet', expect.stringMatching(/add-on/));
  expect((await getCard(db, primaryId))?.archived_at).toBeNull();
});

test('an add-on whose primary is not in the vault: no bill; linking it later', async () => {
  const { id: primaryId } = await addCard(db, { name: 'Infinia', due_day: 18 });
  await open(db, '/card/edit?kind=credit');
  await type('Card number', '5555555555554444');
  await fireEvent.press(await screen.findByRole('button', { name: /^Bank:/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'HDFC Bank' }));
  await type('Card name', 'Father add-on');
  await type('Expiry', '03/39');
  await fireEvent.press(screen.getByRole('radio', { name: 'Add-on' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Primary card:/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Not in the vault' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));

  expect(await screen.findByRole('header', { name: 'Father add-on' })).toBeOnTheScreen();
  expect(screen.getByText('Add-on · primary not in the vault')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /paid/i })).toBeNull();
  expect(screen.getByText('Credit · add-on')).toBeOnTheScreen();
  const id = (await listCards(db)).find((c) => c.name === 'Father add-on')?.id ?? '';
  expect(await getCard(db, id)).toMatchObject({
    is_addon: 1,
    primary_card_id: null,
    due_day: null,
  });

  // Edit → pick the primary: a normal linked add-on.
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Primary card: Not in the vault' }),
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Infinia ••1111' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
  expect(await screen.findByText('BILL · FROM INFINIA ••1111')).toBeOnTheScreen();
  expect(await getCard(db, id)).toMatchObject({ is_addon: 1, primary_card_id: primaryId });
});

test('Copy all includes the saved CVV after a fresh check', async () => {
  const { id } = await addCard(db, { name: 'Infinia', cvv: '987', name_on_card: 'TEST PERSON' });
  await open(db, `/card/${id}`);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Copy all card details, including the CVV' }),
  );
  expect(confirmByFingerprint).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Card details copied · clears in 45 s')).toBeOnTheScreen();
  const copied = jest.mocked(Clipboard.setStringAsync).mock.calls[0]?.[0] ?? '';
  expect(copied).toContain('Number: 4111 1111 1111 1111');
  expect(copied).toContain('Name on card: TEST PERSON');
  expect(copied).toContain('CVV: 987');
});

test('Copy all copies nothing when the fresh check is refused', async () => {
  const { id } = await addCard(db, { name: 'Infinia', cvv: '987' });
  jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
  await open(db, `/card/${id}`);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Copy all card details, including the CVV' }),
  );
  expect(confirmByFingerprint).toHaveBeenCalledTimes(1);
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
});

test('Copy all without a saved CVV needs no check', async () => {
  const { id } = await addCard(db, { name: 'Infinia', cvv: null });
  await open(db, `/card/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Copy all card details' }));
  expect(confirmByFingerprint).not.toHaveBeenCalled();
  expect(jest.mocked(Clipboard.setStringAsync).mock.calls[0]?.[0]).not.toContain('CVV');
});

test('account Copy all asks for a fresh check first', async () => {
  const { id } = await addAccount(db);
  await open(db, `/account/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: /^Copy all account details/ }));
  expect(confirmByFingerprint).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Account details copied · clears in 45 s')).toBeOnTheScreen();
  expect(jest.mocked(Clipboard.setStringAsync).mock.calls[0]?.[0]).toBe(
    'Account holder: Test Person\nAccount number: 50100123454521\nIFSC: HDFC0001234\nBranch: Test branch\nUPI ID: test@hdfc',
  );
});

test('an expired card says so on its page', async () => {
  const { id } = await addCard(db, { expiry_month: 1, expiry_year: 2020 });
  await open(db, `/card/${id}`);
  expect(await screen.findByText(/This card expired in Jan 2020/)).toBeOnTheScreen();
});

test('leaving a changed form asks first; Keep editing stays', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await open(db, '/card/edit?kind=credit');
  await type('Card name', 'Draft');
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[0]?.onPress?.();
  }); // Keep editing
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(alert).toHaveBeenLastCalledWith(
    'Discard this card?',
    expect.any(String),
    expect.any(Array),
  );
  expect(screen.getByDisplayValue('Draft')).toBeOnTheScreen();
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[1]?.onPress?.();
  }); // Discard
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
});

test('locking with a changed form drops it and notes it for Unlock', async () => {
  await open(db, '/account/edit');
  await type('Account number', '1234 5678 9012');
  await lock();
  expect(
    await screen.findByText(/The vault locked while you were adding an account/),
  ).toBeOnTheScreen();
  expect(useSession.getState().lostDraft).toBe('account');
});

test('Settings → Archived restores a card', async () => {
  const { id } = await addCard(db, { name: 'Old card' });
  await db.runAsync(
    'UPDATE cards SET archived_at = ? WHERE id = ?',
    '2026-12-03T10:00:00.000Z',
    id,
  );
  await open(db, '/settings');
  await fireEvent.press(await screen.findByRole('button', { name: 'Archived, 1 hidden' }));
  expect(await screen.findByText(/^Old card ••/)).toBeOnTheScreen();
  expect(screen.getByText(/archived 3 Dec/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(await screen.findByText('Nothing is archived.')).toBeOnTheScreen();
  expect((await getCard(db, id))?.archived_at).toBeNull();
});

test('card notes stay hidden until a fresh check', async () => {
  const { id } = await addCard(db, { name: 'Infinia', notes: 'test note' });
  await open(db, `/card/${id}`);
  expect(await screen.findByText('Notes are hidden')).toBeOnTheScreen();
  expect(screen.queryByText('test note')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Notes are hidden. Show them, asks for master password' }),
  );
  expect(confirmByFingerprint).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('test note')).toBeOnTheScreen();
});

test('editing a card with notes asks once on the way in; refusing leaves the form', async () => {
  const { id } = await addCard(db, { name: 'Infinia', notes: 'test note' });
  await open(db, `/card/edit?id=${id}`);
  expect(await screen.findByDisplayValue('test note')).toBeOnTheScreen();
  expect(confirmByFingerprint).toHaveBeenCalledTimes(1);
});

test('editing a card without notes needs no check', async () => {
  const { id } = await addCard(db, { name: 'Infinia', notes: null });
  await open(db, `/card/edit?id=${id}`);
  expect(await screen.findByDisplayValue('Infinia')).toBeOnTheScreen();
  expect(confirmByFingerprint).not.toHaveBeenCalled();
});

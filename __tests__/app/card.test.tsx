import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { listBanks } from '@/data/banks';
import { setBillPaid } from '@/data/bill-payments';
import { getCard, getCardCvv, listCards } from '@/data/cards';
import { formatDayMonth, isoDate, nextDueDate } from '@/data/dates';
import type { Db } from '@/db/types';
import { checkPassword, confirmByFingerprint } from '@/vault/vault-service';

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

async function type(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
}
async function pick(field: RegExp, option: string) {
  await fireEvent.press(screen.getByRole('button', { name: field }));
  await fireEvent.press(await screen.findByRole('button', { name: option }));
}

test('add a credit card with a new bank, then see it', async () => {
  await open(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Credit card' }));
  expect(await screen.findByRole('header', { name: 'Add credit card' })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Save card' }));
  expect(await screen.findByText('Pick a bank.')).toBeOnTheScreen();
  expect(screen.getByText('Give the card a name, like Infinia.')).toBeOnTheScreen();

  await type('Card number', '4111 1111 1111 1111');
  expect(screen.getByText('Visa · number checks out')).toBeOnTheScreen();
  await pick(/^Bank:/, '+ New bank');
  await type('Bank name', 'Test Bank');
  await fireEvent.press(screen.getByRole('button', { name: 'Save bank' }));
  expect(await screen.findByRole('button', { name: 'Bank: Test Bank' })).toBeOnTheScreen();
  await type('Card name', 'Everyday');
  await type('Expiry', '03/39');
  await type('Name on card', 'TEST PERSON');
  await pick(/^Due day:/, '18th');
  await type('Credit limit', '₹2,00,000');
  await type('CVV (optional)', '123');
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));

  expect(await screen.findByRole('header', { name: 'Everyday' })).toBeOnTheScreen();
  expect(screen.getByText('Test Bank · Credit · Self')).toBeOnTheScreen();
  expect(screen.getByText('₹2,00,000')).toBeOnTheScreen();
  const [saved] = await listCards(db);
  expect(saved).toMatchObject({ name: 'Everyday', due_day: 18, has_cvv: 1 });
  expect(await getCardCvv(db, saved?.id ?? '')).toBe('123');
});

test('a debit card links to an account at its bank', async () => {
  const { bank_id, id: accountId } = await addAccount(db);
  await open(db, '/card/edit?kind=debit');
  expect(await screen.findByRole('header', { name: 'Add debit card' })).toBeOnTheScreen();
  await type('Card number', '5555555555554444');
  await pick(/^Bank:/, 'HDFC Bank');
  await type('Card name', 'Millennia');
  await type('Expiry', '0339');
  await pick(/^Linked account:/, 'Savings ••4521');
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
  expect(await screen.findByRole('header', { name: 'Millennia' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Linked account: Savings ••4521' })).toBeOnTheScreen();
  const [saved] = await listCards(db);
  expect(saved).toMatchObject({ bank_id, linked_account_id: accountId, kind: 'debit' });
});

test('the number shows on tap and hides again after 25 s', async () => {
  const { id } = await addCard(db, { name: 'Infinia' });
  await open(db, `/card/${id}`);
  jest.useFakeTimers();
  try {
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Show card number ending 1111' }),
    );
    expect(screen.getByText('4111 1111 1111 1111')).toBeOnTheScreen();
    expect(screen.getByText('Number shown · hides again in 25 s')).toBeOnTheScreen();
    await act(() => {
      jest.advanceTimersByTime(25_000);
    });
    expect(screen.queryByText('4111 1111 1111 1111')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show card number ending 1111' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hide now' }));
    expect(screen.queryByText('4111 1111 1111 1111')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('copy number and expiry; nothing asks for a fingerprint', async () => {
  const { id } = await addCard(db);
  await open(db, `/card/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Copy card number' }));
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('4111111111111111');
  expect(await screen.findByText('Number copied · clears in 45 s')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Copy expiry' }));
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('03/29');
  await fireEvent.press(screen.getByRole('button', { name: 'Copy name on card' }));
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('Test Person');
  expect(confirmByFingerprint).not.toHaveBeenCalled();
});

test('the CVV asks every time; cancelled means nothing is shown or copied', async () => {
  const { id } = await addCard(db, { cvv: '987' });
  await open(db, `/card/${id}`);
  const cvvButton = await screen.findByRole('button', { name: /Show and copy CVV/ });
  jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
  await fireEvent.press(cvvButton);
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  expect(screen.queryByText('987')).toBeNull();
  await fireEvent.press(cvvButton);
  expect(await screen.findByText('987')).toBeOnTheScreen();
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('987');
  await fireEvent.press(cvvButton);
  expect(confirmByFingerprint).toHaveBeenCalledTimes(3);
  // Tapping the card keeps the number shown but hides the CVV.
  await fireEvent.press(screen.getByLabelText(/^Card number/));
  expect(screen.queryByText('987')).toBeNull();
});

test('with fingerprint off, the CVV asks for the master password', async () => {
  const { id } = await addCard(db, { cvv: '987' });
  jest.mocked(confirmByFingerprint).mockResolvedValue('password');
  jest
    .mocked(checkPassword)
    .mockResolvedValueOnce({ ok: false, reason: 'wrong', retryAt: 0 })
    .mockResolvedValueOnce({ ok: true });
  await open(db, `/card/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: /Show and copy CVV/ }));
  expect(await screen.findByText('Confirm it’s you')).toBeOnTheScreen();
  await type('Master password', 'nope');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
  expect(await screen.findByText('Wrong password.')).toBeOnTheScreen();
  expect(screen.queryByText('987')).toBeNull();
  await type('Master password', 'right one');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
  expect(await screen.findByText('987')).toBeOnTheScreen();
  expect(checkPassword).toHaveBeenLastCalledWith('right one');
});

test('cancelling the password prompt shows nothing', async () => {
  const { id } = await addCard(db, { cvv: '987' });
  jest.mocked(confirmByFingerprint).mockResolvedValue('password');
  await open(db, `/card/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: /Show and copy CVV/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText('987')).toBeNull();
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
});

test('edit keeps the CVV when left blank, and shows the change', async () => {
  const { id } = await addCard(db, { name: 'Infinia', cvv: '987' });
  await open(db, `/card/${id}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Edit' }));
  expect(await screen.findByDisplayValue('4111 1111 1111 1111')).toBeOnTheScreen();
  expect(screen.getByText('Leave blank to keep the saved CVV.')).toBeOnTheScreen();
  await type('Card name', 'Infinia Metal');
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
  expect(await screen.findByRole('header', { name: 'Infinia Metal' })).toBeOnTheScreen();
  expect(await getCardCvv(db, id)).toBe('987');
});

test('archive asks first, then leaves the wallet', async () => {
  const { id } = await addCard(db, { name: 'Infinia' });
  const alert = jest.spyOn(Alert, 'alert');
  await open(db, `/card/${id}`);
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[0]?.onPress?.();
  }); // Cancel
  await fireEvent.press(await screen.findByRole('button', { name: 'Archive' }));
  expect((await getCard(db, id))?.archived_at).toBeNull();
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[1]?.onPress?.();
  }); // Archive
  await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
  expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
  expect(screen.queryByText(/^Infinia/)).toBeNull();
  expect((await getCard(db, id))?.archived_at).toEqual(expect.any(String));
});

test('an unknown card says so', async () => {
  await open(db, '/card/nope');
  expect(await screen.findByText('This card is no longer in the vault.')).toBeOnTheScreen();
});

test('a built-in bank can be picked; it joins your banks when the card is saved', async () => {
  await open(db, '/card/edit');
  await type('Card number', '4111111111111111');
  await pick(/^Bank:/, 'ICICI Bank');
  await type('Card name', 'Amazon Pay');
  await type('Expiry', '03/39');
  await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
  expect(await screen.findByText('ICICI Bank · Credit · Self')).toBeOnTheScreen();
  expect(await listBanks(db)).toEqual([
    expect.objectContaining({ name: 'ICICI Bank', short_code: 'ICICI' }),
  ]);
});

describe('bill payments', () => {
  const dueText = formatDayMonth(nextDueDate(18, new Date()));

  test('mark the bill paid, then undo', async () => {
    const { id } = await addCard(db, { name: 'Infinia' });
    await open(db, `/card/${id}`);
    expect(await screen.findByText(`${dueText} · not paid yet`)).toBeOnTheScreen();
    expect(
      screen.getByText('Daily from 3 days before the due date, until marked paid'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: `Mark the ${dueText} bill paid` }));
    expect(await screen.findByText(`Paid for ${dueText}`)).toBeOnTheScreen();
    expect((await getCard(db, id))?.paid_dues).toBe(isoDate(nextDueDate(18, new Date())));
    await fireEvent.press(
      screen.getByRole('button', { name: `Undo: mark the ${dueText} bill not paid` }),
    );
    expect(await screen.findByText(`${dueText} · not paid yet`)).toBeOnTheScreen();
    expect((await getCard(db, id))?.paid_dues).toBeNull();
  });

  test('tracking off: the due date shows, with no paid controls', async () => {
    const { id } = await addCard(db, { track_bill_paid: false });
    await open(db, `/card/${id}`);
    expect(await screen.findByText(dueText)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /bill paid/ })).toBeNull();
    expect(screen.getByText('Off · bills not tracked')).toBeOnTheScreen();
  });

  test('an add-on shows its primary’s bill state, without controls', async () => {
    const { id: primary, bank_id } = await addCard(db, { name: 'Infinia' });
    const { id } = await addCard(db, { bank_id, primary_card_id: primary });
    await setBillPaid(db, primary, isoDate(nextDueDate(18, new Date())), true);
    await open(db, `/card/${id}`);
    expect(await screen.findByText(`Paid for ${dueText}`)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
  });

  test('the form switch is on for new cards, and turning it off is saved', async () => {
    const { id } = await addCard(db, { name: 'Infinia' });
    await open(db, `/card/${id}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit' }));
    const toggle = await screen.findByRole('switch', { name: 'Track bill payments' });
    expect(toggle).toBeChecked();
    expect(
      screen.getByText(
        'Mark each bill paid on the card. Turn off for cards someone else pays; the due date still shows.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(toggle);
    await fireEvent.press(screen.getByRole('button', { name: 'Save card' }));
    expect(await screen.findByRole('header', { name: 'Infinia' })).toBeOnTheScreen();
    expect((await getCard(db, id))?.track_bill_paid).toBe(0);
    expect(screen.queryByRole('button', { name: /bill paid/ })).toBeNull();
  });
});

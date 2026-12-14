import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { getAccount, getAccountSecrets, listAccounts } from '@/data/accounts';
import { listPeople } from '@/data/people';
import type { Db } from '@/db/types';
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

describe('account', () => {
  test('add an account for a new person', async () => {
    await addAccount(db); // gives us HDFC Bank
    await open(db);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Bank account' }));
    await fireEvent.press(await screen.findByRole('button', { name: /^Bank:/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'HDFC Bank' }));
    await fireEvent.press(screen.getByRole('button', { name: /^Type:/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Salary' }));
    await type('Account number', '1234 5678 9012');
    await type('IFSC', 'bad');
    await fireEvent.press(screen.getByRole('button', { name: 'Add a person' }));
    await type('Name', 'Father');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByText('IFSC is 11 characters, like HDFC0001234.')).toBeOnTheScreen();
    await type('IFSC', 'hdfc0009999');
    await fireEvent.press(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByRole('header', { name: 'Salary ••9012' })).toBeOnTheScreen();
    expect(screen.getByText('HDFC Bank · Father')).toBeOnTheScreen();
    expect(screen.getByText('HDFC0009999')).toBeOnTheScreen();
  });

  test('a new Self account suggests Self’s last holder name; another owner’s does not', async () => {
    await addAccount(db); // Self, holder "Test Person"
    await open(db, '/account/edit');
    expect(await screen.findByDisplayValue('Test Person')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a person' }));
    await type('Name', 'Father');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByLabelText('Account holder name')).toHaveDisplayValue('');
    await type('Account holder name', 'Father Full Name');
    await fireEvent.press(await screen.findByRole('button', { name: /^Bank:/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'HDFC Bank' }));
    await type('Account number', '1234 5678 9012');
    await fireEvent.press(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByText('Father Full Name')).toBeOnTheScreen();
    expect(screen.getByText('Account holder')).toBeOnTheScreen();
  });

  test('number and notes stay hidden until a fresh check, every time', async () => {
    const { id } = await addAccount(db);
    await addCard(db, { kind: 'debit', name: 'Millennia', linked_account_id: id });
    await open(db, `/account/${id}`);
    expect(await screen.findByText('•••• •••• 4521')).toBeOnTheScreen();
    expect(screen.queryByText('test note')).toBeNull();

    jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
    await fireEvent.press(screen.getByRole('button', { name: /Show account number/ }));
    expect(screen.getByText('•••• •••• 4521')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: /Show account number/ }));
    expect(await screen.findByText('5010 0123 4545 21')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Copy account number' }));
    expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('50100123454521');
    expect(confirmByFingerprint).toHaveBeenCalledTimes(3);

    await fireEvent.press(screen.getByRole('button', { name: /Notes are hidden/ }));
    expect(await screen.findByText('test note')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Copy IFSC' }));
    expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('HDFC0001234');
    await fireEvent.press(screen.getByRole('button', { name: 'Copy UPI ID' }));
    expect(confirmByFingerprint).toHaveBeenCalledTimes(4); // IFSC and UPI need no check
    expect(screen.getByRole('button', { name: /Debit card: Millennia/ })).toBeOnTheScreen();
  });

  test('customer ID: Show and Copy each ask for a fresh check', async () => {
    const { id } = await addAccount(db, { customer_id: 'CUST1234582' });
    await open(db, `/account/${id}`);
    expect(await screen.findByText('••••••82')).toBeOnTheScreen();
    jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
    await fireEvent.press(screen.getByRole('button', { name: /Show customer ID/ }));
    expect(screen.queryByText('CUST1234582')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /Show customer ID/ }));
    expect(await screen.findByText('CUST1234582')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Copy customer ID' }));
    expect(await screen.findByText('Customer ID copied · clears in 45 s')).toBeOnTheScreen();
    expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('CUST1234582');
    expect(confirmByFingerprint).toHaveBeenCalledTimes(3);
  });

  test('no customer ID: no row', async () => {
    const { id } = await addAccount(db);
    await open(db, `/account/${id}`);
    expect(await screen.findByText('•••• •••• 4521')).toBeOnTheScreen();
    expect(screen.queryByText('Customer ID')).toBeNull();
  });

  test('a second account for the same person at that bank pre-fills the customer ID', async () => {
    const { bank_id } = await addAccount(db, { customer_id: 'CUST1234582' });
    await open(db, `/account/edit?bank=${bank_id}`);
    expect(await screen.findByDisplayValue('CUST1234582')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a person' }));
    await type('Name', 'Father');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByLabelText('Customer ID (optional)')).toHaveDisplayValue('');
    await fireEvent.press(screen.getByRole('button', { name: 'Self' }));
    expect(await screen.findByDisplayValue('CUST1234582')).toBeOnTheScreen();
    await type('Account number', '1234 5678 9012');
    await fireEvent.press(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByRole('header', { name: 'Savings ••9012' })).toBeOnTheScreen();
    const saved = (await listAccounts(db)).find((a) => a.last4 === '9012');
    expect((await getAccountSecrets(db, saved?.id ?? ''))?.customer_id).toBe('CUST1234582');
  });

  test('editing asks first; cancelled goes back without showing secrets', async () => {
    const { id } = await addAccount(db);
    await open(db, `/account/${id}`);
    jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit' }));
    expect(await screen.findByText('•••• •••• 4521')).toBeOnTheScreen();
    expect(screen.queryByDisplayValue('50100123454521')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByDisplayValue('50100123454521')).toBeOnTheScreen();
    await type('Notes (optional)', '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByText('•••• •••• 4521')).toBeOnTheScreen();
    expect(await getAccountSecrets(db, id)).toEqual({
      number: '50100123454521',
      notes: null,
      customer_id: null,
    });
  });

  test('archive', async () => {
    const { id } = await addAccount(db);
    jest.spyOn(Alert, 'alert').mockImplementationOnce((_t, _m, b) => {
      b?.[1]?.onPress?.();
    });
    await open(db, `/account/${id}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Archive' }));
    expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
    expect(await listAccounts(db)).toEqual([]);
    expect((await getAccount(db, id))?.archived_at).toEqual(expect.any(String));
  });

  test('an unknown account says so', async () => {
    await open(db, '/account/nope');
    expect(await screen.findByText('This account is no longer in the vault.')).toBeOnTheScreen();
  });
});

describe('Profile → People', () => {
  test('add, rename, and a person in use cannot be removed', async () => {
    await open(db);
    await fireEvent.press(screen.getByRole('tab', { name: 'Profile' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'People, Self' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a person' }));
    await type('Name', 'Mom');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Mom, Nothing saved yet' }));
    await type('Name', 'Mother');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByRole('button', { name: 'Mother, Nothing saved yet' }),
    ).toBeOnTheScreen();

    const mother = (await listPeople(db))[1]?.id ?? '';
    await addAccount(db, { person_id: mother });
    await fireEvent.press(screen.getByRole('button', { name: 'Mother, Nothing saved yet' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(
        'Mother can’t be removed: 1 card, account or gift card uses it, archived ones included.',
      ),
    ).toBeOnTheScreen();
  });

  test('an unused person can be removed; Self is fixed, not a button', async () => {
    await open(db, '/people');
    expect(await screen.findByLabelText(/^Self, fixed, You/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Self/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a person' }));
    await type('Name', 'Uncle');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Uncle, Nothing saved yet' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove' }));
    expect(screen.queryByRole('button', { name: /^Uncle/ })).toBeNull();
    expect((await listPeople(db)).map((p) => p.name)).toEqual(['Self']);
  });
});

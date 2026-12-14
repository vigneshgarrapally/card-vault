import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import { Buffer } from 'react-native-quick-crypto';

import { formatDate, formatDayMonth, fromIsoDate, isoDate } from '@/data/dates';
import { getGiftCard, getGiftPin, listGiftCards, markGiftUsedUp } from '@/data/gift-cards';
import { addPerson, SELF_ID } from '@/data/people';
import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';
import { confirmByFingerprint } from '@/vault/vault-service';

import { addCard, addGiftCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
jest.mock('@/vault/vault-file', () => ({
  readVaultFile: () =>
    Promise.resolve({
      keys: {
        version: 1,
        kdf: { N: 1024, r: 8, p: 1 },
        pw: { salt: 'AA==', wrapped: { iv: 'AA==', ct: 'AA==', tag: 'AA==' } },
        rk: { salt: 'AA==', wrapped: { iv: 'AA==', ct: 'AA==', tag: 'AA==' } },
      },
    }),
}));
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
  mockFs.reset();
  jest.mocked(confirmByFingerprint).mockResolvedValue('ok');
  db = await unlockedVault();
});

/** YYYY-MM-DD, `n` days from today. */
const inDays = (n: number) => {
  const d = new Date();
  return isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};
const press = async (name: string | RegExp) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};
const type = async (label: string, value: string) => {
  await fireEvent.changeText(await screen.findByLabelText(label), value);
};

test('Gift cards tab: empty, then add one from the form', async () => {
  await open(db);
  await fireEvent.press(screen.getByRole('tab', { name: 'Gift cards' }));
  expect(await screen.findByText('No gift cards yet')).toBeOnTheScreen();
  await press('Add a gift card');
  expect(await screen.findByRole('header', { name: 'Add gift card' })).toBeOnTheScreen();
  await press('Save gift card');
  expect(await screen.findByText('Choose the brand.')).toBeOnTheScreen();
  expect(screen.getByText('Add the balance left.')).toBeOnTheScreen();

  await press('Brand: Choose');
  await type('Search brands', 'tanis');
  await press('Tanishq');
  await type('Card number or code', '7012 3345 9081 4471');
  await type('PIN (optional)', '123456');
  await type('Balance left (₹)', '13,345');
  await type('Original value (₹)', '25000');
  await type('Expires on', 'not a date');
  await press('Save gift card');
  expect(await screen.findByText('Use a date like 26/12/2026.')).toBeOnTheScreen();
  const expiry = fromIsoDate(inDays(17));
  await type(
    'Expires on',
    `${String(expiry.getDate())}/${String(expiry.getMonth() + 1)}/${String(expiry.getFullYear())}`,
  );
  await type('Notes (optional)', 'Works in stores only');
  await press('Save gift card');

  expect(await screen.findByRole('header', { name: 'Tanishq' })).toBeOnTheScreen();
  expect(screen.getByText('Gift card · Self')).toBeOnTheScreen();
  expect(screen.getByText('₹13,345')).toBeOnTheScreen();
  expect(screen.getByText('left of ₹25,000')).toBeOnTheScreen();
  expect(screen.getByText(/17 days left$/)).toBeOnTheScreen();
  expect(screen.getByText('7012 3345 9081 4471')).toBeOnTheScreen();
  expect(screen.queryByText('123456')).toBeNull();
  const [saved] = await listGiftCards(db);
  expect(saved).toMatchObject({ brand: 'Tanishq', has_pin: 1, expiry_date: inDays(17) });
});

test('the list: total, banner, rows expiring first, search, used-up count', async () => {
  const spouse = await addPerson(db, 'Spouse');
  await addGiftCard(db, {
    brand: 'Myntra',
    expiry_date: inDays(60),
    person_id: spouse,
    balance_paise: 150_000,
  });
  await addGiftCard(db, { brand: 'Tanishq', expiry_date: inDays(17) });
  await addGiftCard(db, { brand: 'BookMyShow', expiry_date: null, balance_paise: 100_000 });
  await markGiftUsedUp(db, await addGiftCard(db, { brand: 'Old' }));
  await open(db, '/gifts');

  expect(await screen.findByText('₹15,845')).toBeOnTheScreen();
  expect(screen.getByText('left on 3 gift cards')).toBeOnTheScreen();
  const due = formatDayMonth(fromIsoDate(inDays(17)));
  expect(screen.getByText('Tanishq ••4471 · ₹13,345 expires in 17 days')).toBeOnTheScreen();
  expect(screen.getByText(`${due} · Self`)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: `Tanishq ••4471, ₹13,345, expires ${due}, Self` }),
  ).toBeOnTheScreen();
  expect(screen.getByText('no expiry')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Used up and expired: 1' })).toBeOnTheScreen();

  await type('Search gift cards', 'spouse');
  expect(screen.getByText('Myntra')).toBeOnTheScreen();
  expect(screen.queryByText('BookMyShow')).toBeNull();
  await type('Search gift cards', 'zzz');
  expect(screen.getByText('Nothing matches “zzz”.')).toBeOnTheScreen();
  await type('Search gift cards', '');

  await fireEvent.press(screen.getByRole('link', { name: /^Tanishq ••4471 · ₹13,345 expires/ }));
  expect(await screen.findByRole('header', { name: 'Tanishq' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Update balance' })).toBeOnTheScreen();
});

test('a brand with several cards is one group: expand, show more, add another', async () => {
  const dad = await addPerson(db, 'Father');
  for (let i = 0; i < 6; i += 1) {
    await addGiftCard(db, {
      number: `70123345908100${String(i).padStart(2, '0')}`,
      expiry_date: inDays(40 + i),
      person_id: i < 4 ? dad : SELF_ID,
      balance_paise: 100_000,
      value_paise: 1_000_000,
    });
  }
  await addGiftCard(db, {
    brand: ' tanishq',
    number: '7012334590819999',
    expiry_date: null,
    value_paise: 1_000_000,
  });
  await addGiftCard(db, { brand: 'Swiggy', expiry_date: null });
  await open(db, '/gifts');

  const next = `next expires ${formatDate(fromIsoDate(inDays(40)))}`;
  await press(`Tanishq, 7 cards, ₹19,345, ${next}`);
  expect(screen.getByText('••0000')).toBeOnTheScreen();
  expect(screen.getByText('••0003')).toBeOnTheScreen();
  expect(screen.queryByText('••0004')).toBeNull();
  expect(screen.getByRole('button', { name: /^Swiggy ••4471/ })).toBeOnTheScreen(); // single row
  await press('Show 3 more Tanishq');
  expect(screen.getByText('••9999')).toBeOnTheScreen(); // no expiry last
  expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();

  await press('Add another Tanishq');
  expect(await screen.findByRole('header', { name: 'Add gift card' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Brand: Tanishq' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Original value (₹)')).toHaveDisplayValue('10000');
  expect(screen.getByRole('button', { name: 'Father' })).toBeSelected();
});

test('search by last 4 opens the matching group', async () => {
  await addGiftCard(db, { number: '7012334590810001' });
  await addGiftCard(db, { number: '7012334590810002' });
  await addGiftCard(db, { number: '7012334590810003' });
  await open(db, '/gifts');
  await screen.findByLabelText('Search gift cards');
  expect(screen.queryByText('••0002')).toBeNull();
  await addGiftCard(db, { brand: 'Swiggy', number: '7012334590811111' });
  await type('Search gift cards', '000');
  expect(screen.getByText('••0002')).toBeOnTheScreen();
  expect(screen.queryByText('Swiggy')).toBeNull();
  await type('Search gift cards', '0002'); // one match: a plain row
  expect(screen.getByRole('button', { name: /^Tanishq ••0002, / })).toBeOnTheScreen();
});

test('the PIN asks every time, shows and copies; the number copies without asking', async () => {
  const id = await addGiftCard(db);
  await open(db, `/gift/${id}`);
  jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
  await press('Show PIN, asks for master password');
  expect(screen.queryByText('123456')).toBeNull();
  await press('Show PIN, asks for master password');
  expect(await screen.findByText('123456')).toBeOnTheScreen();
  expect(confirmByFingerprint).toHaveBeenCalledTimes(2);
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('123456');
  expect(screen.getByText('PIN copied · clears in 45 s')).toBeOnTheScreen();

  await press('Copy card number');
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('7012334590814471');
  expect(confirmByFingerprint).toHaveBeenCalledTimes(2);
});

test('Update balance in a sheet', async () => {
  const id = await addGiftCard(db, { value_paise: null, expiry_date: null });
  await open(db, `/gift/${id}`);
  expect(await screen.findByText('No expiry')).toBeOnTheScreen();
  expect(screen.getByText('left')).toBeOnTheScreen();
  await press('Update balance');
  await type('Balance left (₹)', 'abc');
  await press('Save balance');
  expect(await screen.findByText('Use digits only, like 500000.')).toBeOnTheScreen();
  await type('Balance left (₹)', '995');
  await press('Save balance');
  expect(await screen.findByText('₹995')).toBeOnTheScreen();
  expect((await getGiftCard(db, id))?.balance_paise).toBe(99_500);
});

test('edit keeps the PIN unless removed', async () => {
  const id = await addGiftCard(db);
  await open(db, `/gift/${id}`);
  await press('Edit');
  expect(await screen.findByRole('header', { name: 'Edit gift card' })).toBeOnTheScreen();
  await press('Brand: Tanishq');
  await press('Add a custom brand');
  await type('Name', 'Tanishq Gold');
  await press('Food & grocery');
  await press('Add brand');
  expect(await screen.findByRole('button', { name: 'Brand: Tanishq Gold' })).toBeOnTheScreen();
  await press('Save gift card');
  expect(await screen.findByRole('header', { name: 'Tanishq Gold' })).toBeOnTheScreen();
  expect(await getGiftPin(db, id)).toBe('123456');

  await press('Edit');
  await press('Remove saved PIN');
  await press('Save gift card');
  await waitFor(() => {
    expect(screen.queryByRole('header', { name: 'Edit gift card' })).toBeNull();
  });
  expect(await getGiftPin(db, id)).toBeNull();
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Show PIN, asks for master password' })).toBeNull();
  });
});

test('Mark used up asks first, then it is in Archived to restore or delete forever', async () => {
  const id = await addGiftCard(db, {
    brand: 'Amazon',
    number: '1234567890124410',
    balance_paise: 0,
  });
  const alert = jest.spyOn(Alert, 'alert');
  await open(db, `/gift/${id}`);
  await act(() => {
    useSession.setState({ dek: Buffer.alloc(32, 1) });
  });
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[0]?.onPress?.();
  }); // Cancel
  await press('Mark used up');
  expect((await getGiftCard(db, id))?.used_up_at).toBeNull();
  alert.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[1]?.onPress?.();
  });
  await press('Mark used up');
  expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
  expect((await getGiftCard(db, id))?.archived_at).toEqual(expect.any(String));

  await act(() => {
    router.push('/archived');
  });
  expect(await screen.findByText('GIFT CARDS')).toBeOnTheScreen();
  expect(screen.getByText(/^₹0 left · Self · used up /)).toBeOnTheScreen();
  await press('Restore');
  expect(await screen.findByText('Nothing is archived.')).toBeOnTheScreen();
  expect((await getGiftCard(db, id))?.used_up_at).toBeNull();
});

test('Archived: delete a used-up gift card forever', async () => {
  const id = await addGiftCard(db, {
    brand: 'Amazon',
    number: '1234567890124410',
    balance_paise: 0,
  });
  await markGiftUsedUp(db, id);
  await open(db, '/archived');
  await act(() => {
    useSession.setState({ dek: Buffer.alloc(32, 1) });
  });
  await press('Delete Amazon ••4410 forever');
  expect(await screen.findByText(/^Gift card · ₹0 left · Self · used up/)).toBeOnTheScreen();
  await press('Delete forever');
  expect(await screen.findByText('Nothing is archived.')).toBeOnTheScreen();
  expect(await getGiftCard(db, id)).toBeNull();
});

test('the Add menu offers a gift card', async () => {
  await addCard(db);
  await open(db);
  await press('Add');
  await press('Gift card');
  expect(await screen.findByRole('header', { name: 'Add gift card' })).toBeOnTheScreen();
});

test('the brand picker: Recent first, then categories; search, and a custom brand by name', async () => {
  await addGiftCard(db, { brand: 'Swiggy' });
  await open(db, '/gift/edit');
  await press('Brand: Choose');
  expect(await screen.findByRole('button', { name: 'Swiggy, 1 card' })).toBeOnTheScreen();
  const headers = screen.getAllByRole('header').map((h) => String(h.props.children));
  expect(headers).toEqual(
    expect.arrayContaining(['Recent', 'Marketplaces', 'Travel, rides, movies & wallets', 'Custom']),
  );
  await type('Search brands', 'Lulu Mall');
  expect(screen.queryByRole('header', { name: 'Recent' })).toBeNull();
  await press('Add “Lulu Mall” as a custom brand');
  expect(screen.getByLabelText('Name')).toHaveDisplayValue('Lulu Mall');
  await press('Add brand');
  expect(await screen.findByRole('button', { name: 'Brand: Lulu Mall' })).toBeOnTheScreen();
});

test('Profile → Gift card brands: built-in ones locked, custom ones renamed; delete blocked while used', async () => {
  await addGiftCard(db, { brand: 'Tanishq' });
  await markGiftUsedUp(db, await addGiftCard(db, { brand: 'Lulu Mall' }));
  await open(db, '/gift-brands');
  expect(await screen.findByText('2 in use · 1 custom')).toBeOnTheScreen();
  expect(screen.getByLabelText('Tanishq, Built-in, 1 card')).toBeOnTheScreen();
  await press('Lulu Mall, Custom, Other · 1 card. Rename or delete');
  await press('Delete brand');
  expect(
    await screen.findByText(
      'Lulu Mall can’t be deleted: 1 gift card uses it, archived ones included. Move or delete it first.',
    ),
  ).toBeOnTheScreen();
  await type('Name', 'Lulu Hypermarket');
  await press('Save brand');
  expect(
    await screen.findByRole('button', { name: /^Lulu Hypermarket, Custom/ }),
  ).toBeOnTheScreen();
  expect((await listGiftCards(db)).length).toBe(1);
  const [used] = await db.getAllAsync<{ brand: string }>(
    'SELECT brand FROM gift_cards WHERE archived_at IS NOT NULL',
  );
  expect(used?.brand).toBe('Lulu Hypermarket');
});

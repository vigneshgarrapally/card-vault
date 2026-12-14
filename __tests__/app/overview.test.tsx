import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { listBillPayments, setBillPaid } from '@/data/bill-payments';
import { addPerson } from '@/data/people';
import type { Db } from '@/db/types';

import { addAccount, addCard, addGiftCard } from '../../test-utils/fixtures';
import { fixDate } from '../../test-utils/fixed-date';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/fingerprint-key', () => ({ canUseFingerprint: () => Promise.resolve(true) }));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(() => Promise.resolve('ok')),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
}));

fixDate(new Date(2026, 11, 13, 10)); // Sunday 13 Dec 2026

let db: Db;
let magnus: string;
beforeEach(async () => {
  db = await unlockedVault();
  const father = await addPerson(db, 'Father');
  const { bank_id } = await addAccount(db);
  magnus = (
    await addCard(db, {
      bank_id,
      name: 'Magnus',
      number: '4012888888881881',
      person_id: father,
      due_day: 5,
    })
  ).id;
  const regalia = (await addCard(db, { bank_id, name: 'Regalia Gold', due_day: 15 })).id;
  const infinia = (
    await addCard(db, { bank_id, name: 'Infinia', number: '5555555555554444', due_day: 18 })
  ).id;
  await addCard(db, { bank_id, name: 'Untracked', due_day: 20, track_bill_paid: false });
  await addCard(db, { bank_id, kind: 'debit', name: 'Debit', due_day: null });
  for (const [id, due] of [
    [magnus, '2026-11-05'],
    [regalia, '2026-11-15'],
    [infinia, '2026-11-18'],
    [infinia, '2026-12-18'],
  ] as const) {
    await setBillPaid(db, id, due, true);
  }
  await addGiftCard(db, { expiry_date: '2026-12-26' });
});

const toOverview = async () => {
  await open(db);
  await fireEvent.press(screen.getByRole('tab', { name: 'Overview' }));
  await screen.findByRole('header', { name: 'Overview' });
};

test('numbers, this month’s bills by group, and what’s expiring', async () => {
  await toOverview();
  expect(screen).toHavePathname('/overview');
  expect(screen.getByRole('tab', { name: 'Overview' })).toBeSelected();
  expect(screen.getByText('Sunday, 13 Dec')).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: '1 bank, open the list' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: '4 credit cards, open the list' })).toBeOnTheScreen();
  expect(
    screen.getByRole('link', { name: 'Gift cards, ₹13,345 on 1 card, 1 brand, open the list' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'December bills · 1 of 3 paid' })).toBeOnTheScreen();
  expect(screen.getByRole('progressbar', { name: 'December bills paid' })).toHaveAccessibilityValue(
    {
      min: 0,
      max: 3,
      now: 1,
    },
  );
  for (const h of ['Overdue · 1', 'Due soon · 1']) {
    expect(screen.getByRole('header', { name: h })).toBeOnTheScreen();
  }
  expect(screen.queryByRole('header', { name: /^Upcoming/ })).toBeNull();
  expect(screen.getByText('8 days overdue')).toBeOnTheScreen();
  // Mark paid only on Overdue and Due soon rows.
  expect(screen.getAllByRole('button', { name: /^Mark .* paid for/ })).toHaveLength(2);
  expect(screen.getByRole('header', { name: 'Paid · 1, open' })).toBeOnTheScreen();
  // Not tracked starts folded.
  expect(screen.queryByText(/^Untracked/)).toBeNull();
  await fireEvent.press(screen.getByRole('header', { name: 'Not tracked · 1, folded' }));
  expect(screen.getByText(/^Untracked/)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Expiring in 30 days · 1' })).toBeOnTheScreen();
  expect(screen.getByText('13 days left')).toBeOnTheScreen();
  // No person chips on Overview.
  expect(screen.queryByRole('button', { name: 'Everyone' })).toBeNull();
});

test('Mark paid moves the bill to Paid, with Undo', async () => {
  await toOverview();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Mark Magnus ending 1881 paid for 5 Dec' }),
  );
  expect(
    await screen.findByRole('header', { name: 'December bills · 2 of 3 paid' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Magnus ••1881 marked paid for 5 Dec')).toBeOnTheScreen();
  expect((await listBillPayments(db, magnus)).map((p) => p.due_date)).toContain('2026-12-05');
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(
    await screen.findByRole('header', { name: 'December bills · 1 of 3 paid' }),
  ).toBeOnTheScreen();
  expect((await listBillPayments(db, magnus)).map((p) => p.due_date)).not.toContain('2026-12-05');
});

test('all paid: the next due date, Paid folded', async () => {
  for (const [name, due] of [
    ['Magnus', '2026-12-05'],
    ['Regalia Gold', '2026-12-15'],
  ] as const) {
    const row = await db.getFirstAsync<{ id: string }>('SELECT id FROM cards WHERE name = ?', name);
    await setBillPaid(db, String(row?.id), due, true);
  }
  await toOverview();
  expect(screen.getByRole('header', { name: 'December bills · 3 of 3 paid' })).toBeOnTheScreen();
  expect(screen.getByText('All paid for December')).toBeOnTheScreen();
  expect(screen.getByText('Next due: Magnus ••1881 on 5 Jan')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Paid · 3, folded' })).toBeOnTheScreen();
});

test('tiles open the matching list; a row opens its card', async () => {
  await toOverview();
  await fireEvent.press(screen.getByRole('link', { name: '4 credit cards, open the list' }));
  expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  expect(
    screen.getByRole('button', { name: 'Filter by bank, type or network, 1 on' }),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('tab', { name: 'Overview' }));
  await fireEvent.press(await screen.findByRole('link', { name: /^Gift cards, / }));
  expect(await screen.findByRole('header', { name: 'Gift cards' })).toBeOnTheScreen();

  await act(() => {
    router.push('/overview');
  });
  await fireEvent.press(await screen.findByRole('link', { name: /^Magnus ending 1881/ }));
  expect(screen).toHavePathname(`/card/${magnus}`);
});

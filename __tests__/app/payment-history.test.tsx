import { fireEvent, screen } from 'expo-router/testing-library';

import { setBillPaid } from '@/data/bill-payments';
import type { Db } from '@/db/types';

import { addCard } from '../../test-utils/fixtures';
import { fixDate } from '../../test-utils/fixed-date';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/fingerprint-key', () => ({ canUseFingerprint: () => Promise.resolve(true) }));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(() => Promise.resolve('ok')),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
}));

fixDate(new Date(2026, 11, 13, 10)); // 13 Dec 2026

let db: Db;
let infinia: string;
beforeEach(async () => {
  db = await unlockedVault();
  infinia = (await addCard(db, { name: 'Infinia', number: '5555555555554444' })).id; // due 18th
  await db.runAsync(
    "UPDATE cards SET created_at = '2026-08-01T00:00:00.000Z' WHERE id = ?",
    infinia,
  );
  await setBillPaid(db, infinia, '2026-10-18', true); // marked today: late
  await setBillPaid(db, infinia, '2026-11-18', true);
});

const toHistory = async (cardId: string) => {
  await open(db, `/card/${cardId}`);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Payment history, Last 12 months' }),
  );
  await screen.findByRole('header', { name: 'Payment history' });
};

test('card → Payment history: summary, grid, a tapped cell, legend and the disclaimer', async () => {
  await toHistory(infinia);
  expect(screen).toHavePathname('/card/history');
  expect(screen.getByText('Infinia ••4444 · HDFC Bank · Self')).toBeOnTheScreen();
  // Aug (tracking started 1 Aug, due 18th) and Sep not marked; Oct and Nov marked 13 Dec: late.
  expect(screen.getByText('2 paid late, 2 not marked')).toBeOnTheScreen();
  expect(screen.getByText('In the last 12 months · tracking since Aug 2026')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '2025' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '2026' })).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: /, / })).toHaveLength(24);
  expect(
    screen.getByRole('button', { name: 'July 2026, before tracking started' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'December 2026, due 18 Dec, not marked yet' }),
  ).toBeOnTheScreen();
  const oct = screen.getByRole('button', { name: 'October 2026, paid late, marked 13 Dec' });
  await fireEvent.press(oct);
  expect(oct).toBeSelected();
  expect(screen.getByText('October 2026 · Paid late')).toBeOnTheScreen();
  expect(screen.getByText('Due 18 Oct · marked paid 13 Dec · 56 days late')).toBeOnTheScreen();
  for (const l of ['On time', 'Late', 'Not marked', 'Due', 'Not tracked']) {
    expect(screen.getByText(l)).toBeOnTheScreen();
  }
  expect(
    screen.getByText('Only what you marked in Tijori. Not your credit report.'),
  ).toBeOnTheScreen();
});

test('an add-on shows its primary’s history; tracking off shows none', async () => {
  const { bank_id } = (await db.getFirstAsync<{ bank_id: string }>(
    'SELECT bank_id FROM cards WHERE id = ?',
    infinia,
  )) ?? { bank_id: '' };
  const addon = (await addCard(db, { bank_id, name: 'Add-on', primary_card_id: infinia })).id;
  await toHistory(addon);
  expect(screen).toHaveSearchParams({ id: infinia });

  const off = (await addCard(db, { bank_id, name: 'Off', track_bill_paid: false })).id;
  await open(db, `/card/${off}`);
  await screen.findByRole('header', { name: 'Off' });
  expect(screen.queryByRole('button', { name: /^Payment history/ })).toBeNull();
});

test('a passed, unmarked bill shows as overdue on the card page, and can be marked', async () => {
  await setBillPaid(db, infinia, '2026-12-18', true);
  const magnus = (await addCard(db, { name: 'Magnus', number: '4012888888881881', due_day: 5 })).id;
  await setBillPaid(db, magnus, '2026-11-05', true);
  await open(db, `/card/${magnus}`);
  expect(await screen.findByText('Payment overdue · 8 days')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Mark the 5 Dec bill paid' }));
  expect(await screen.findByText('Next payment due')).toBeOnTheScreen();
  expect(screen.getByText(/^5 Jan/)).toBeOnTheScreen();
});

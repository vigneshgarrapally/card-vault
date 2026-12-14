import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import type { Db } from '@/db/types';

import { addCard } from '../../test-utils/fixtures';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/fingerprint-key', () => ({ canUseFingerprint: () => Promise.resolve(true) }));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(() => Promise.resolve('ok')),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
}));

let db: Db;
beforeEach(async () => {
  db = await unlockedVault();
  await addCard(db);
});

const tab = (name: string) => fireEvent.press(screen.getByRole('tab', { name }));
const noOnHoldFeatures = () => {
  expect(screen.queryByText(/loan|to do/i)).toBeNull();
  expect(screen.queryByLabelText(/loan|to do/i)).toBeNull();
};

test('the bar moves between Banks, Gift cards, Overview and Profile; back lands on Banks', async () => {
  await open(db);
  expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel as string)).toEqual([
    'Banks',
    'Gift cards',
    'Overview',
    'Profile',
  ]);
  expect(screen.getByRole('tab', { name: 'Banks' })).toBeSelected();
  noOnHoldFeatures();

  await tab('Gift cards');
  expect(await screen.findByRole('header', { name: 'Gift cards' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/gifts');
  expect(screen.getByRole('tab', { name: 'Gift cards' })).toBeSelected();
  noOnHoldFeatures();

  await tab('Overview');
  expect(await screen.findByRole('header', { name: 'Overview' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/overview');
  noOnHoldFeatures();

  await tab('Profile');
  expect(await screen.findByRole('header', { name: 'Profile' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/settings');
  noOnHoldFeatures();

  // Profile replaced Gift cards, so back (Android back) goes to Banks.
  await act(() => {
    router.back();
  });
  expect(screen).toHavePathname('/');

  await tab('Profile');
  await tab('Banks');
  expect(screen).toHavePathname('/');
  expect(router.canGoBack()).toBe(false);
});

test('the bar is only on the top-level screens', async () => {
  await open(db, '/banks');
  expect(await screen.findByText(/every one, even with nothing in it/)).toBeOnTheScreen();
  expect(screen.queryByRole('tab', { name: 'Banks' })).toBeNull();
});

test.each([
  ['Credit card', '/card/edit', { kind: 'credit' }],
  ['Debit card', '/card/edit', { kind: 'debit' }],
  ['Bank account', '/account/edit', {}],
  ['Gift card', '/gift/edit', {}],
])('the + menu: %s', async (choice, path, params) => {
  await open(db, '/gifts');
  await fireEvent.press(await screen.findByRole('button', { name: 'Add' }));
  expect(screen.getByText('What are you adding?')).toBeOnTheScreen();
  for (const name of ['Credit card', 'Debit card', 'Bank account', 'Gift card']) {
    expect(screen.getByRole('button', { name })).toBeOnTheScreen();
  }
  noOnHoldFeatures();
  await fireEvent.press(screen.getByRole('button', { name: choice }));
  expect(screen).toHavePathname(path);
  expect(screen).toHaveSearchParams(params);
  expect(screen.queryByText('What are you adding?')).toBeNull();
});

test('Close shuts the + menu', async () => {
  await open(db);
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByText('What are you adding?')).toBeNull();
  expect(screen).toHavePathname('/');
});

test('Profile is a short index: one row per page, Appearance inline, no reminder switches', async () => {
  await open(db);
  await tab('Profile');
  await screen.findByRole('header', { name: 'Profile' });
  const rows = (await screen.findAllByRole('button', { name: /^[A-Z][a-z ]+, / })).map(
    (b) => String(b.props.accessibilityLabel).split(',')[0],
  );
  expect(rows).toEqual([
    'Banks',
    'Gift card brands',
    'People',
    'Security',
    'Backup and restore',
    'Archived',
  ]);
  expect(screen.getByRole('radio', { name: 'System' })).toBeOnTheScreen();
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.getByText('Tijori 1.0 · no internet access')).toBeOnTheScreen();
  expect(screen.queryByText(/^Gift cards:/)).toBeNull();
});

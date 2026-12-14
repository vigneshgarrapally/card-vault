import { fireEvent, screen } from 'expo-router/testing-library';

import { listBanks, saveBank } from '@/data/banks';
import { addPerson } from '@/data/people';
import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve({}) }));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(() => Promise.resolve('ok')),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
}));
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(() => Promise.resolve()),
  getStringAsync: jest.fn(() => Promise.resolve('')),
}));

let db: Db;
beforeEach(async () => {
  db = await unlockedVault();
});

test('an empty vault says what to do', async () => {
  await open(db);
  expect(await screen.findByText('Your vault is empty')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Add a card or account' }));
  expect(screen.getByRole('button', { name: 'Credit card' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Bank account' })).toBeOnTheScreen();
});

test('cards and accounts are grouped by bank, with the bill banner and helpline', async () => {
  const hdfc = await saveBank(db, {
    name: 'HDFC Bank',
    helpline: '1800 202 6161',
  });
  await addAccount(db, { bank_id: hdfc });
  const today = new Date();
  await addCard(db, { bank_id: hdfc, name: 'Infinia', due_day: today.getDate() });
  await open(db);
  expect(await screen.findByText('HDFC Bank')).toBeOnTheScreen();
  // Folded: counts, the person's initial and the due date, no rows.
  expect(screen.getByText('1 account · 1 card')).toBeOnTheScreen();
  expect(screen.getByText('S', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: /^Savings account ending 4521/ })).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: /^HDFC Bank, 1 account, 1 card, Self, bill due/ }),
  );
  expect(screen.getByRole('link', { name: /Infinia bill due today/ })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Savings account ending 4521, Self' })).toBeOnTheScreen();
  // A one-person bank has no person headings; rows have no type badges.
  expect(screen.queryByRole('header', { name: /^Self/ })).toBeNull();
  expect(screen.queryByText('Credit')).toBeNull();
  expect(screen.getByRole('button', { name: 'Call HDFC Bank helpline' })).toBeOnTheScreen();
});

test('search shows a flat list with context; person chips switch whose things show', async () => {
  const spouse = await addPerson(db, 'Spouse');
  const hdfc = await saveBank(db, { name: 'HDFC Bank', helpline: null });
  await addCard(db, { bank_id: hdfc, name: 'Infinia', number: '4111111111111111', due_day: null });
  await addCard(db, {
    bank_id: hdfc,
    name: 'Magnus',
    number: '5555555555554444',
    person_id: spouse,
    due_day: null,
  });
  await open(db);
  await screen.findByLabelText('Search cards and accounts');
  expect(screen.queryByText(/^Infinia/)).toBeNull(); // banks start folded
  await fireEvent.changeText(screen.getByLabelText('Search cards and accounts'), '4444');
  expect(screen.getByText('1 match')).toBeOnTheScreen();
  expect(screen.queryByText(/^Infinia/)).toBeNull();
  expect(
    screen.getByRole('link', { name: 'Magnus, credit card ending 4444, HDFC Bank, Spouse' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('HDFC · Credit · Spouse')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
  await fireEvent.changeText(screen.getByLabelText('Search cards and accounts'), 'zzz');
  expect(screen.getByText('Nothing matches “zzz”')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear search and filters' }));

  // Person chips: Everyone is picked; picking one counts only theirs and keeps banks folded.
  expect(screen.getByRole('button', { name: 'Everyone', selected: true })).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: /^HDFC Bank, 2 cards, Self, Spouse/ }),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Spouse' }));
  expect(screen.getByRole('button', { name: 'Spouse', selected: true })).toBeOnTheScreen();
  expect(screen.getByText('1 bank · Spouse')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'HDFC Bank, 1 card' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'HDFC Bank, 1 card' }));
  expect(screen.getByText(/^Magnus/)).toBeOnTheScreen();
  expect(screen.queryByText(/^Infinia/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Everyone' }));
  expect(screen.getByText(/^Infinia/)).toBeOnTheScreen();
});

test('only the person chips scroll sideways; Filter is pinned after them', async () => {
  await addPerson(db, 'Brother');
  await addCard(db, { due_day: null });
  await open(db);
  type Node = ReturnType<typeof screen.getByRole> | null;
  const scrollOf = (el: Node) => {
    let n = el?.parent ?? null;
    while (n && !(n.props as { horizontal?: boolean }).horizontal) n = n.parent;
    return n;
  };
  const label = (b: NonNullable<Node>) =>
    (b.props as { accessibilityLabel: string }).accessibilityLabel;
  const filter = await screen.findByRole('button', { name: /^Filter by bank, type or network/ });
  const scroll = scrollOf(screen.getByRole('button', { name: 'Everyone' }));
  expect(scroll?.props).toMatchObject({ horizontal: true, showsHorizontalScrollIndicator: false });
  const buttons = screen.getAllByRole('button');
  expect(buttons.filter((b) => scrollOf(b) === scroll).map(label)).toEqual([
    'Everyone',
    'Self',
    'Brother',
  ]);
  expect(scrollOf(filter)).toBeNull();
  const order = buttons.map(label);
  expect(order.indexOf(label(filter))).toBe(order.indexOf('Brother') + 1);
});

test('the Filter sheet narrows by bank, type and network and shows a count', async () => {
  const axis = await saveBank(db, { name: 'Axis Bank', helpline: '' });
  await addAccount(db);
  await addCard(db, { name: 'Infinia', due_day: null });
  await addCard(db, { name: 'Magnus', bank_id: axis, due_day: null });
  await open(db);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Filter by bank, type or network, none on' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Credit' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(
    screen.getByRole('button', { name: 'Filter by bank, type or network, 1 on' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Filter · 1')).toBeOnTheScreen();
  // Filtering opens the matching banks.
  expect(screen.getByText(/^Infinia/)).toBeOnTheScreen();
  expect(screen.getByText(/^Magnus/)).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: /^Savings account/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Filter by bank/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'AXIS' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByText(/^Infinia/)).toBeNull();
  expect(screen.getByText(/^Magnus/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /^Filter by bank/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(
    screen.getByRole('button', { name: 'Filter by bank, type or network, none on' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/^Magnus/)).toBeNull(); // folded again
});

test('Expand all opens every bank; Collapse all folds them again', async () => {
  const axis = await saveBank(db, { name: 'Axis Bank', helpline: '' });
  await addCard(db, { name: 'Infinia', due_day: null });
  await addCard(db, { name: 'Magnus', bank_id: axis, due_day: null });
  await open(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Expand all' }));
  expect(screen.getByText(/^Infinia/)).toBeOnTheScreen();
  expect(screen.getByText(/^Magnus/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Collapse all' }));
  expect(screen.queryByText(/^Infinia/)).toBeNull();
  expect(screen.queryByText(/^Magnus/)).toBeNull();
});

test('tapping a bank edits it, with no fresh check (nothing secret on a bank)', async () => {
  const { confirmByFingerprint } = jest.requireMock<{ confirmByFingerprint: jest.Mock }>(
    '@/vault/vault-service',
  );
  const id = await saveBank(db, { name: 'My Co-op Bank', helpline: '1800 1234' });
  await addCard(db, { bank_id: id });
  await open(db);
  await fireEvent.press(await screen.findByRole('button', { name: /^My Co-op Bank, 1 card/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Edit My Co-op Bank' }));
  expect(await screen.findByDisplayValue('1800 1234')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Customer ID (optional)')).toBeNull();
  expect(confirmByFingerprint).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Bank name'), 'My Bank');
  await fireEvent.press(screen.getByRole('button', { name: 'Save bank' }));
  expect(await screen.findByRole('button', { name: /^My Bank, 1 card/ })).toBeOnTheScreen(); // still open
  expect(screen.getByRole('button', { name: 'Edit My Bank' })).toBeOnTheScreen();
  expect((await listBanks(db))[0]?.name).toBe('My Bank');
});

test('Lock now locks', async () => {
  await open(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Lock now' }));
  expect(useSession.getState().status).toBe('locked');
});

test('a bank with two people is split under person headings that fold', async () => {
  const hdfc = await saveBank(db, { name: 'HDFC Bank', helpline: null });
  const brother = await addPerson(db, 'Brother');
  const { id: acc } = await addAccount(db, { bank_id: hdfc });
  await addCard(db, {
    bank_id: hdfc,
    kind: 'debit',
    name: 'Millennia',
    number: '5555555555554444',
    linked_account_id: acc,
    due_day: null,
  });
  await addCard(db, { bank_id: hdfc, name: 'Infinia', person_id: brother, due_day: null });
  await open(db);
  await fireEvent.press(await screen.findByRole('button', { name: /^HDFC Bank, 1 account/ }));
  // The debit card sits under its account: no "Linked to" line, and its label names the account.
  expect(
    screen.getByRole('link', {
      name: 'Millennia, debit card ending 4444, under Savings account ending 4521, Self',
    }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/Linked to/)).toBeNull();
  const self = screen.getByRole('header', { name: 'Self, open' });
  expect(self).toBeExpanded();
  expect(screen.getByRole('header', { name: 'Brother, open' })).toBeOnTheScreen();

  await fireEvent.press(self);
  const folded = screen.getByRole('header', { name: 'Self, folded, 2 items' });
  expect(folded).toBeCollapsed();
  expect(screen.getByText('Self · 2')).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: /^Savings account/ })).toBeNull();
  expect(screen.getByText(/^Infinia/)).toBeOnTheScreen(); // Brother's rows stay

  await fireEvent.press(folded);
  expect(screen.getByRole('link', { name: /^Savings account/ })).toBeOnTheScreen();

  // A person chip: no headings.
  await fireEvent.press(screen.getByRole('button', { name: 'Self' }));
  expect(screen.queryByRole('header', { name: /^Self/ })).toBeNull();
});

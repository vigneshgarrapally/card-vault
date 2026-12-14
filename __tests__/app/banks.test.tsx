import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { Buffer } from 'react-native-quick-crypto';

import { archiveAccount } from '@/data/accounts';
import { resolveBankId } from '@/data/bank-catalog';
import { listBanks, saveBank } from '@/data/banks';
import { archiveCard, getCard } from '@/data/cards';
import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';
import { confirmByFingerprint } from '@/vault/vault-service';

import { addAccount, addCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
// vault.json: the app opens on Unlock; local copies need its (fake) wrapped keys.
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

let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  mockFs.reset();
  jest.mocked(confirmByFingerprint).mockResolvedValue('ok');
  db = await unlockedVault();
});

/** Open the app on `url` with the data key in the session (local copies need it). */
async function openWithKey(url: Parameters<typeof open>[1]) {
  await open(db, url);
  await act(() => {
    useSession.setState({ dek: Buffer.alloc(32, 1) });
  });
}

const press = async (name: string | RegExp) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};

const localCopies = () => [...mockFs.files.keys()].filter((p) => p.startsWith('doc/backups/'));

test('Settings → Banks lists every bank, empty ones too; Add a bank opens the sheet', async () => {
  const hdfc = await saveBank(db, { name: 'HDFC Bank', helpline: null });
  await addCard(db, { bank_id: hdfc });
  await saveBank(db, { name: 'Kotak Mahindra Bank', helpline: null });
  await open(db, '/settings');
  await press('Banks, 2 banks · helplines, delete');
  expect(await screen.findByText('2 banks · every one, even with nothing in it')).toBeOnTheScreen();
  expect(screen.getByText('IN USE')).toBeOnTheScreen();
  expect(screen.getByText('NOT IN THE WALLET')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'HDFC Bank, 1 card' })).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Kotak Mahindra Bank, Nothing saved yet' }),
  ).toBeTruthy();

  await press('Add a bank');
  await fireEvent.changeText(await screen.findByLabelText('Bank name'), 'Yes Bank');
  await press('Save bank');
  expect(await screen.findByText('3 banks · every one, even with nothing in it')).toBeOnTheScreen();
});

test('bank settings: helpline with Call; no customer ID (it lives on accounts)', async () => {
  await saveBank(db, { name: 'HDFC Bank', helpline: '1800 202 6161' });
  await open(db, '/banks');
  await press(/^HDFC Bank, /);
  expect(await screen.findByText('Nothing saved yet')).toBeOnTheScreen();
  expect(screen.queryByText('Customer ID')).toBeNull();
  const call = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await press('Call HDFC Bank helpline');
  expect(call).toHaveBeenCalledWith('tel:1800 202 6161');
});

test('a bank with nothing saved shows Not saved and no Call', async () => {
  const id = await saveBank(db, { name: 'Spare Bank', helpline: null });
  await open(db, `/bank/${id}`);
  expect(await screen.findByText('Not saved')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Call / })).toBeNull();
});

test('Delete bank while something active uses it: lists what, deletes nothing', async () => {
  const id = await saveBank(db, { name: 'HDFC Bank', helpline: null });
  await addCard(db, { bank_id: id, name: 'Infinia' });
  await archiveCard(db, (await addCard(db, { bank_id: id, name: 'Regalia' })).id);
  await openWithKey(`/bank/${id}`);
  expect(await screen.findByText('Credit card · Self · archived')).toBeOnTheScreen();
  await press('Delete bank');
  expect(await screen.findByText('HDFC Bank is still in use')).toBeOnTheScreen();
  expect(
    screen.getByText('Archive these, or move them to another bank, first. Then you can delete it.'),
  ).toBeOnTheScreen();
  expect(screen.getAllByText('Infinia ••1111')).toHaveLength(2); // the screen and the sheet
  await press('OK');
  expect(screen.queryByText('HDFC Bank is still in use')).toBeNull();
  expect(await listBanks(db)).toHaveLength(1);
});

test('Delete bank with only archived items: deletes it and them, after a local copy', async () => {
  const id = await saveBank(db, { name: 'E2E Test Bank', helpline: null });
  const { id: card } = await addCard(db, { bank_id: id, name: 'E2E Credit' });
  await archiveCard(db, card);
  await archiveAccount(db, (await addAccount(db, { bank_id: id })).id);
  await openWithKey('/banks');
  await press(/^E2E Test Bank, Nothing active · 2 archived/);
  await press('Delete bank');
  expect(await screen.findByText('Delete E2E Test Bank forever?')).toBeOnTheScreen();
  expect(screen.getByText('Its 2 archived items are deleted with it:')).toBeOnTheScreen();

  await press('Cancel');
  expect(screen.queryByText('Delete E2E Test Bank forever?')).toBeNull();
  await press('Delete bank');
  await press('Delete forever');
  expect(await screen.findByText('0 banks · every one, even with nothing in it')).toBeOnTheScreen();
  expect(await listBanks(db)).toEqual([]);
  expect(await getCard(db, card)).toBeNull();
  expect(localCopies()).toHaveLength(1);
});

test('an empty bank: no list line in the delete sheet', async () => {
  const id = await saveBank(db, { name: 'Spare Bank', helpline: null });
  await openWithKey(`/bank/${id}`);
  await press('Delete bank');
  expect(await screen.findByText('Delete Spare Bank forever?')).toBeOnTheScreen();
  expect(screen.queryByText(/deleted with it:/)).toBeNull();
});

test('a failed delete says so and keeps the bank', async () => {
  const id = await saveBank(db, { name: 'Spare Bank', helpline: null });
  await openWithKey(`/bank/${id}`);
  await press('Delete bank');
  mockFs.failWrite = true; // the local copy can't be written
  await press('Delete forever');
  expect(await screen.findByText('Nothing was deleted. Try again.')).toBeOnTheScreen();
  expect(await listBanks(db)).toHaveLength(1);
});

test('a built-in bank: no Delete; its name is locked, its helpline editable', async () => {
  const id = await resolveBankId(db, 'catalog:HDFC Bank');
  await open(db, `/bank/${id}`);
  expect(await screen.findByRole('header', { name: 'HDFC Bank' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Delete bank' })).toBeNull();
  await press('Edit bank');
  expect(await screen.findByText('A built-in bank: its name can’t be changed.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Bank name')).toHaveProp('editable', false);
  await fireEvent.changeText(screen.getByLabelText('Helpline (optional)'), '1800 202 6161');
  await press('Save bank');
  expect(await screen.findByText('1800 202 6161')).toBeOnTheScreen();
  expect((await listBanks(db))[0]).toMatchObject({ name: 'HDFC Bank', builtin: 1 });
});

test('Add a bank with a built-in name gives the built-in bank, not a custom copy', async () => {
  await open(db, '/banks');
  await press('Add a bank');
  await fireEvent.changeText(await screen.findByLabelText('Bank name'), 'axis bank');
  await press('Save bank');
  expect(await screen.findByText('1 bank · every one, even with nothing in it')).toBeOnTheScreen();
  expect(await listBanks(db)).toEqual([
    expect.objectContaining({ name: 'Axis Bank', short_code: 'AXIS', builtin: 1 }),
  ]);
});

test('the pencil edits the bank', async () => {
  const id = await saveBank(db, { name: 'HDFC Bank', helpline: null });
  await open(db, `/bank/${id}`);
  await press('Edit bank');
  await fireEvent.changeText(await screen.findByLabelText('Bank name'), 'HDFC');
  await press('Save bank');
  expect(await screen.findByRole('header', { name: 'HDFC' })).toBeOnTheScreen();
});

test('Archived: delete forever after a confirm; a primary with add-ons is blocked', async () => {
  const { id: primary, bank_id } = await addCard(db, { name: 'Infinia' });
  const { id: addon } = await addCard(db, {
    bank_id,
    name: 'Add-on',
    number: '5555555555554444',
    primary_card_id: primary,
  });
  await archiveCard(db, addon);
  await archiveCard(db, primary);
  await openWithKey('/archived');

  await press('Delete Infinia ••1111 forever');
  expect(await screen.findByText('Delete Infinia ••1111 forever?')).toBeOnTheScreen();
  expect(screen.getByText(/HDFC Bank · Credit card · Self · archived/)).toBeOnTheScreen();
  await press('Delete forever');
  expect(
    await screen.findByText('Delete its add-on cards first: they share this card’s bill.'),
  ).toBeOnTheScreen();
  await press('Cancel');

  await press('Delete Add-on ••4444 forever');
  await press('Delete forever');
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Delete Add-on ••4444 forever' })).toBeNull();
  });
  await press('Delete Infinia ••1111 forever');
  await press('Delete forever');
  expect(await screen.findByText('Nothing is archived.')).toBeOnTheScreen();
  expect(await getCard(db, primary)).toBeNull();
  expect(localCopies().length).toBeGreaterThan(0);
});

test('Archived: deleting an account', async () => {
  const { id } = await addAccount(db);
  await archiveAccount(db, id);
  await openWithKey('/archived');
  await press('Delete Savings ••4521 forever');
  expect(await screen.findByText(/HDFC Bank · Account · Self · archived/)).toBeOnTheScreen();
  await press('Delete forever');
  expect(await screen.findByText('Nothing is archived.')).toBeOnTheScreen();
});

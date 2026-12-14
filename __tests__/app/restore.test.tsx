import { act, fireEvent, screen } from 'expo-router/testing-library';
import type { Buffer } from 'react-native-quick-crypto';

import { listLocalCopies, writeLocalCopy } from '@/backup/backup-files';
import { sealBackup } from '@/backup/format';
import { dumpVault } from '@/backup/vault-data';
import { createVaultKeys, type VaultKeys } from '@/crypto/key-wrap';
import { listCards } from '@/data/cards';
import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';
import { createVaultFromBackup } from '@/vault/vault-service';

import { addCard, addGiftCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { vaultDb } from '../../test-utils/node-db';
import { expectWallet, renderApp } from '../../test-utils/render-app';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
let mockVault: { keys: VaultKeys } | null = null;
jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(mockVault) }));
jest.mock('@/vault/vault-service', () => ({
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
  createVaultFromBackup: jest.fn(),
}));

const PW = 'a long family phrase';
let keys: VaultKeys;
let dek: Buffer;
let db: Db;

beforeAll(async () => {
  ({ keys, dek } = await createVaultKeys(PW, { N: 2 ** 10, r: 8, p: 1 }));
});
beforeEach(async () => {
  jest.clearAllMocks();
  mockFs.reset();
  mockVault = { keys };
  db = await unlockedVault();
  await addCard(db, { name: 'On the phone' });
});

/** A .tijori file at saf://b.tijori holding one card, "From the backup" (and a gift card if asked). */
async function backupFile({ gift = false } = {}) {
  const other = await vaultDb();
  await addCard(other, { name: 'From the backup' });
  if (gift) await addGiftCard(other, { brand: 'Tanishq' });
  const text = sealBackup(dek, keys, await dumpVault(other), new Date('2026-12-02T10:00:00'));
  mockFs.files.set('saf://b.tijori', text);
  mockFs.pickedFile = 'saf://b.tijori';
}

async function pickFile() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Pick a backup file' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Pick a file' }));
  await screen.findByText('b.tijori');
}

async function openRestore() {
  await open(db, '/backup');
  await act(() => {
    useSession.setState({ dek });
  });
  await fireEvent.press(await screen.findByRole('button', { name: /^Restore from a backup,/ }));
}

test('wrong password says so; the right one shows what’s inside; Replace swaps the data', async () => {
  await backupFile();
  await openRestore();
  await pickFile();
  await fireEvent.changeText(screen.getByLabelText('Master password of that backup'), 'nope');
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  expect(await screen.findByText(/That password doesn’t open this backup/)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Master password of that backup'), PW);
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  expect(await screen.findByText('Opened and checked · from 2 Dec')).toBeOnTheScreen();
  expect(screen.queryByText('gift cards')).toBeNull(); // none in this backup: no tile
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(
    await screen.findByText(
      /^Replaced with the backup from 2 Dec: 1 bank, 1 card and 0 accounts\./,
    ),
  ).toBeOnTheScreen();
  expect((await listCards(db)).map((c) => c.name)).toEqual(['From the backup']);
  expect(listLocalCopies()).toHaveLength(1); // what was there before
  await fireEvent.press(screen.getByRole('button', { name: 'Open the wallet' }));
  await expectWallet();
});

test('Merge keeps the phone’s cards; the recovery key opens the backup too', async () => {
  await backupFile();
  await openRestore();
  await pickFile();
  await fireEvent.press(screen.getByRole('button', { name: 'Use the recovery key instead' }));
  await fireEvent.changeText(
    screen.getByLabelText('Recovery key'),
    'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  expect(await screen.findByText('That recovery key doesn’t open this backup.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Use the master password instead' }));
  await fireEvent.changeText(screen.getByLabelText('Master password of that backup'), PW);
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Merge with this phone' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(await screen.findByText(/^Merged in the backup from 2 Dec/)).toBeOnTheScreen();
  expect((await listCards(db)).map((c) => c.name).sort()).toEqual([
    'From the backup',
    'On the phone',
  ]);
});

test('a file that isn’t a backup is refused; a copy on this phone can be picked instead', async () => {
  mockFs.files.set('saf://b.tijori', 'not a backup');
  mockFs.pickedFile = 'saf://b.tijori';
  await openRestore();
  await pickFile();
  expect(screen.getByText('This isn’t a backup this app can open')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Master password of that backup')).toBeNull();
  // A local copy, written now, shows in the picker.
  await writeLocalCopy(db, dek);
  await fireEvent.press(screen.getByRole('button', { name: 'Pick another file' }));
  await fireEvent.press(await screen.findByRole('button', { name: /^\d/ }));
  expect(await screen.findByLabelText('Master password of that backup')).toBeOnTheScreen();
});

test('new phone: Create vault → restore makes the vault from the backup', async () => {
  await backupFile();
  mockVault = null; // no vault on this phone yet
  const fresh = await vaultDb();
  jest.mocked(createVaultFromBackup).mockResolvedValueOnce({ ok: true, db: fresh as never, dek });
  useSession.setState({ status: 'checking', db: null, dek: null });
  await renderApp('/');
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Restore from a backup instead' }),
  );
  await pickFile();
  await fireEvent.changeText(screen.getByLabelText('Master password of that backup'), PW);
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  await screen.findByText('Opened and checked · from 2 Dec');
  expect(screen.queryByRole('radio', { name: 'Merge with this phone' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(await screen.findByText(/^Restored the backup from 2 Dec/)).toBeOnTheScreen();
  expect(createVaultFromBackup).toHaveBeenCalledWith(keys, expect.anything(), expect.anything());
  expect(useSession.getState().status).toBe('unlocked');
  await fireEvent.press(screen.getByRole('button', { name: 'Open the wallet' }));
  await expectWallet();
});

test('gift cards in the backup get their own tile and are counted in the result', async () => {
  await backupFile({ gift: true });
  await openRestore();
  await pickFile();
  await fireEvent.changeText(screen.getByLabelText('Master password of that backup'), PW);
  await fireEvent.press(screen.getByRole('button', { name: 'Open backup' }));
  await screen.findByText('Opened and checked · from 2 Dec');
  expect(screen.getByText('gift cards')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(
    await screen.findByText(/^Replaced with the backup from 2 Dec: .* and 1 gift card\./),
  ).toBeOnTheScreen();
});

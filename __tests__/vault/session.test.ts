import { waitFor } from '@testing-library/react-native';
import { Buffer } from 'react-native-quick-crypto';

import { savePref } from '@/data/prefs';
import { useAppearance } from '@/ui/appearance';

import {
  initSession,
  lock,
  openWallet,
  startNewVault,
  unlocked,
  useSession,
} from '@/vault/session';

import { vaultDb } from '../../test-utils/node-db';

let mockVault: object | null = null;
jest.mock('@/vault/vault-file', () => ({ readVaultFile: () => Promise.resolve(mockVault) }));
jest.mock('@/backup/auto-backup', () => ({
  startAutoBackup: (db: unknown) => db,
  stopAutoBackup: () => Promise.resolve(),
}));
jest.mock('@/lib/clipboard', () => ({ clearCopiedIfOurs: jest.fn(() => Promise.resolve()) }));

const fakeDb = () => ({ closeAsync: jest.fn(() => Promise.resolve()) });
type Db = Parameters<typeof unlocked>[0];

beforeEach(() => {
  mockVault = null;
  useSession.setState({ status: 'checking', db: null, newRecoveryKey: null });
});

test('no vault.json → new; vault.json → locked', async () => {
  await initSession();
  expect(useSession.getState().status).toBe('new');
  mockVault = {};
  await initSession();
  expect(useSession.getState().status).toBe('locked');
});

test('new vault waits on the recovery screen, then opens the wallet', () => {
  useSession.setState({ status: 'new' });
  const db = fakeDb() as unknown as Db;
  startNewVault(db, Buffer.alloc(32), 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');
  expect(useSession.getState()).toMatchObject({
    status: 'new',
    newRecoveryKey: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF',
  });
  openWallet();
  expect(useSession.getState()).toMatchObject({ status: 'unlocked', newRecoveryKey: null, db });
});

test('lock closes the DB, forgets everything and zeroes the key', async () => {
  const db = fakeDb();
  const dek = Buffer.alloc(32, 7);
  unlocked(db as unknown as Db, dek);
  expect(useSession.getState().dek).toBe(dek);
  await lock();
  expect(useSession.getState()).toMatchObject({
    status: 'locked',
    db: null,
    dek: null,
    newRecoveryKey: null,
  });
  expect(db.closeAsync).toHaveBeenCalled();
  expect(dek.every((b) => b === 0)).toBe(true);
});

test('lock during the recovery screen also locks (the vault exists by then)', async () => {
  startNewVault(fakeDb() as unknown as Db, Buffer.alloc(32), 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');
  await lock();
  expect(useSession.getState()).toMatchObject({ status: 'locked', newRecoveryKey: null });
});

test('lock before any vault exists does nothing', async () => {
  useSession.setState({ status: 'new' });
  await lock();
  expect(useSession.getState().status).toBe('new');
});

test("unlocking shows the vault's appearance, replacing the copy read before unlock", async () => {
  const db = await vaultDb();
  await savePref(db, 'appearance', 'light');
  useAppearance.setState({ appearance: 'dark' });
  unlocked(db, Buffer.alloc(32));
  await waitFor(() => {
    expect(useAppearance.getState().appearance).toBe('light');
  });
  expect(useSession.getState().prefs.appearance).toBe('light');
});

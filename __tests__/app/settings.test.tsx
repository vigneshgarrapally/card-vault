import { act, fireEvent, screen } from 'expo-router/testing-library';
import { router, type Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import { Buffer } from 'react-native-quick-crypto';

import { readPrefs } from '@/data/prefs';
import type { Db } from '@/db/types';
import { useAppearance } from '@/ui/appearance';
import { useSession } from '@/vault/session';
import {
  changeMasterPassword,
  confirmByFingerprint,
  isFingerprintOn,
  turnOffFingerprint,
  turnOnFingerprint,
} from '@/vault/vault-service';

import { addCard } from '../../test-utils/fixtures';
import { mockFs } from '../../test-utils/mock-fs';
import { open, unlockedVault } from '../../test-utils/unlocked-app';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
// vault.json: the app opens on Unlock; backups need its (fake) wrapped keys.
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
jest.mock('@/vault/fingerprint-key', () => ({
  canUseFingerprint: () => Promise.resolve(true),
}));
jest.mock('@/vault/vault-service', () => ({
  confirmByFingerprint: jest.fn(() => Promise.resolve('ok')),
  checkPassword: jest.fn(),
  isFingerprintOn: jest.fn(() => Promise.resolve(false)),
  turnOnFingerprint: jest.fn(() => Promise.resolve(true)),
  turnOffFingerprint: jest.fn(() => Promise.resolve()),
  changeMasterPassword: jest.fn(),
}));

let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  mockFs.reset();
  db = await unlockedVault();
  await addCard(db);
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted: true, canAskAgain: true } as never);
});

async function openAt(path: Href, header: string) {
  await open(db, path);
  await act(() => {
    useSession.setState({ dek: Buffer.alloc(32, 1) });
  });
  return screen.findByRole('header', { name: header });
}
const openSettings = () => openAt('/settings', 'Profile');
const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

describe('Profile index', () => {
  test('Android notifications off: a "Reminders are off" row on top opens the app’s settings', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: false } as never);
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await openSettings();
    expect(await screen.findByText('Reminders are off')).toBeOnTheScreen();
    expect(screen.getByText('Tijori can’t show bill and expiry reminders.')).toBeOnTheScreen();
    await press('Turn on reminders in Android settings');
    expect(settings).toHaveBeenCalled();
  });

  test('each row says its real status and opens its page', async () => {
    await openSettings();
    const rows: [string, string][] = [
      ['Banks, 1 bank · helplines, delete', 'Banks'],
      ['Gift card brands, None yet', 'Gift card brands'],
      ['People, Self', 'People'],
      ['Security, Fingerprint off · locks after 1 min', 'Security'],
      ['Backup and restore, No export yet · no copy on phone yet', 'Backup and restore'],
      ['Archived, Nothing archived', 'Archived'],
    ];
    for (const [row, header] of rows) {
      await press(row);
      expect(await screen.findByRole('header', { name: header })).toBeOnTheScreen();
      await act(() => {
        router.back();
      });
      await screen.findByRole('header', { name: 'Profile' });
    }
    expect(screen.queryByRole('switch')).toBeNull(); // reminder switches are gone
    expect(screen.queryByText(/reminder/i)).toBeNull();
  });

  test('summaries follow changes made one level deeper', async () => {
    jest.mocked(isFingerprintOn).mockResolvedValue(true);
    await openSettings();
    await press(/^Security, Fingerprint on/);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Instantly' }));
    await act(() => {
      router.back();
    });
    expect(
      await screen.findByRole('button', { name: 'Security, Fingerprint on · locks instantly' }),
    ).toBeOnTheScreen();
    jest.mocked(isFingerprintOn).mockResolvedValue(false);
  });

  test('Appearance: Light repaints the app, is saved in the vault and copied for Unlock', async () => {
    useAppearance.setState({ appearance: 'dark' });
    const header = await openSettings();
    // Dark is unchanged from before the light theme.
    expect(header).toHaveStyle({ color: '#EEF0F1' });
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeSelected();
    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    expect(screen.getByRole('header', { name: 'Profile' })).toHaveStyle({ color: '#15181B' });
    expect((await readPrefs(db)).appearance).toBe('light');
    expect(mockFs.files.get('doc/appearance.txt')).toBe('light');
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByRole('header', { name: 'Profile' })).toHaveStyle({ color: '#EEF0F1' });
  });
});

describe('export', () => {
  test('banner until the first export; exporting from it hides it', async () => {
    await openSettings();
    expect(await screen.findByText('No backup exported yet')).toBeOnTheScreen();
    mockFs.pickedDir = 'saf://Backups';
    await press('Export');
    expect(await screen.findByText('Backup exported')).toBeOnTheScreen();
    await press('Done');
    expect(
      await screen.findByRole('button', { name: /^Backup and restore, Last export / }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('No backup exported yet')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('no banner while the last export is under 30 days old; shown again after', async () => {
    const save = (iso: string) =>
      db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_export', ?)", iso);
    await save(new Date(Date.now() - 5 * 86_400_000).toISOString());
    await openSettings();
    await screen.findByRole('button', { name: /^Backup and restore, Last export / });
    expect(screen.queryByRole('alert')).toBeNull();
    await save(new Date(Date.now() - 41 * 86_400_000).toISOString());
    await openSettings();
    expect(await screen.findByText('Last export was 41 days ago')).toBeOnTheScreen();
  });

  test('Backup page: export saves the file, says what it holds, and shows the date', async () => {
    await openAt('/backup', 'Backup and restore');
    expect(await screen.findByText('No backup exported yet')).toBeOnTheScreen();
    mockFs.pickedDir = 'saf://Backups';
    await press('Export encrypted backup');
    expect(await screen.findByText('Backup exported')).toBeOnTheScreen();
    expect(screen.getByText(/1 bank, 1 card and 0 accounts/)).toBeOnTheScreen();
    expect([...mockFs.files.keys()].some((p) => p.startsWith('saf://Backups/Tijori_'))).toBe(true);
    await press('Done');
    expect(await screen.findByText(/ · Tijori_\d{4}-\d\d-\d\d\.tijori$/)).toBeOnTheScreen();
  });

  test('a failed export says so and leaves no file; Pick another folder retries', async () => {
    await openAt('/backup', 'Backup and restore');
    mockFs.pickedDir = 'saf://Full';
    mockFs.failWrite = true;
    await press('Export encrypted backup');
    expect(await screen.findByText('Backup not exported')).toBeOnTheScreen();
    expect([...mockFs.files.keys()].some((p) => p.startsWith('saf://Full'))).toBe(false);
    await press('Pick another folder');
    expect(await screen.findByText('Backup exported')).toBeOnTheScreen();
  });

  test('Restore opens from Backup and goes back to it', async () => {
    await openAt('/backup', 'Backup and restore');
    await press(/^Restore from a backup,/);
    expect(await screen.findByRole('header', { name: 'Restore from a backup' })).toBeOnTheScreen();
    await press('Back');
    expect(await screen.findByRole('header', { name: 'Backup and restore' })).toBeOnTheScreen();
  });
});

describe('Security', () => {
  const openSecurity = () => openAt('/security', 'Security');

  test('lock delay and screenshot choices are saved in the vault', async () => {
    await openSecurity();
    await fireEvent.press(await screen.findByRole('radio', { name: 'Instantly' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Hide from screenshots' }));
    expect(useSession.getState().prefs.lockDelayMs).toBe(0);
    expect(await readPrefs(db)).toEqual({
      lockDelayMs: 0,
      hideScreens: false,
      appearance: 'dark',
    });
  });

  test('fingerprint unlock can be turned on and off', async () => {
    await openSecurity();
    const recoveryRow = (asks: string) =>
      screen.getByRole('button', { name: `Show recovery key, Asks for your ${asks}` });
    expect(recoveryRow('master password')).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('switch', { name: 'Unlock with fingerprint' }));
    expect(turnOnFingerprint).toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: 'Unlock with fingerprint' })).toBeChecked();
    expect(recoveryRow('fingerprint')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Unlock with fingerprint' }));
    expect(turnOffFingerprint).toHaveBeenCalled();
    expect(recoveryRow('master password')).toBeOnTheScreen();
  });

  describe('recovery key', () => {
    test('shown after a fresh check, with no copy button; Done goes back to Security', async () => {
      await db.runAsync(
        "INSERT INTO meta (key, value) VALUES ('recovery_key', 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF')",
      );
      await openSecurity();
      await press('Show recovery key, Asks for your master password');
      expect(
        await screen.findByLabelText('Recovery key: AAAA, BBBB, CCCC, DDDD, EEEE, FFFF'),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /copy/i })).toBeNull();
      await press('Done');
      expect(await screen.findByRole('header', { name: 'Security' })).toBeOnTheScreen();
    });

    test('a cancelled check goes straight back', async () => {
      jest.mocked(confirmByFingerprint).mockResolvedValueOnce('cancelled');
      await openSecurity();
      await press(/^Show recovery key/);
      expect(await screen.findByRole('header', { name: 'Security' })).toBeOnTheScreen();
      expect(screen.queryByLabelText(/^Recovery key:/)).toBeNull();
    });
  });

  describe('change master password', () => {
    async function openForm() {
      await openSecurity();
      await press('Change master password');
      await screen.findByRole('header', { name: 'Change master password' });
    }

    test('a wrong current password is said, and nothing changes', async () => {
      jest
        .mocked(changeMasterPassword)
        .mockResolvedValueOnce({ ok: false, reason: 'wrong', retryAt: 0 });
      await openForm();
      await type('Current password', 'nope');
      await type('New password', 'a brand new family phrase');
      await type('Type it again', 'a brand new family phrase');
      expect(screen.getByText('Matches')).toBeOnTheScreen();
      await press('Change password');
      expect(await screen.findByText('Wrong password.')).toBeOnTheScreen();
    });

    test('new passwords must match; the right one changes it and goes back to Security', async () => {
      jest.mocked(changeMasterPassword).mockResolvedValueOnce({ ok: true });
      await openForm();
      await type('Current password', 'a long family phrase');
      await type('New password', 'a brand new family phrase');
      await type('Type it again', 'a brand new family phrasx');
      await press('Change password');
      expect(screen.getByText('The two passwords don’t match')).toBeOnTheScreen();
      await type('Type it again', 'a brand new family phrase');
      await press('Change password');
      expect(changeMasterPassword).toHaveBeenCalledWith(
        expect.anything(),
        'a long family phrase',
        'a brand new family phrase',
      );
      expect(await screen.findByRole('header', { name: 'Security' })).toBeOnTheScreen();
    });
  });
});

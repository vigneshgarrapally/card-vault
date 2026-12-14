import type { Buffer } from 'react-native-quick-crypto';
import { create } from 'zustand';

import { startAutoBackup, stopAutoBackup } from '@/backup/auto-backup';
import { DEFAULT_PREFS, type Prefs, readPrefs, savePref } from '@/data/prefs';
import type { Db } from '@/db/types';
import { refreshReminders } from '@/reminders/schedule';
import { clearCopiedIfOurs } from '@/lib/clipboard';
import { loadAppearance, showAppearance } from '@/ui/appearance';

import { readVaultFile } from './vault-file';

/** checking → new (no vault) | locked → unlocked. Locking closes the DB and zeroes the key. */
type Status = 'checking' | 'new' | 'locked' | 'unlocked';

interface Session {
  status: Status;
  db: Db | null;
  /** The data key while unlocked: local backups, password change and fingerprint need it. */
  dek: Buffer | null;
  /** Shown once on /setup/recovery, then dropped. */
  newRecoveryKey: string | null;
  /** A form had unsaved changes when the vault locked, e.g. "card": said once on Unlock. */
  lostDraft: string | null;
  /** Read from the vault on unlock; the defaults until then. */
  prefs: Prefs;
  /** The card or gift card a tapped reminder is about, opened once the vault is unlocked. */
  pendingHref: `/card/${string}` | `/gift/${string}` | null;
}

export const useSession = create<Session>()(() => ({
  status: 'checking',
  db: null,
  dek: null,
  newRecoveryKey: null,
  lostDraft: null,
  prefs: DEFAULT_PREFS,
  pendingHref: null,
}));

const ignore = () => undefined;

/** The vault's settings; its appearance replaces the plain copy shown before unlock. */
function gotPrefs(prefs: Prefs): void {
  useSession.setState({ prefs });
  showAppearance(prefs.appearance);
}

/** Wrap the DB for auto-backup and reminders, and load the user's settings. */
function opened(db: Db, dek: Buffer): Db {
  void readPrefs(db).then(gotPrefs, ignore);
  void refreshReminders(db).catch(ignore);
  return startAutoBackup(db, dek, refreshReminders);
}

/** After a restore replaced the settings table. */
export async function reloadPrefs(): Promise<void> {
  const { db } = useSession.getState();
  if (db) gotPrefs(await readPrefs(db));
}

export async function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): Promise<void> {
  const { db, prefs } = useSession.getState();
  if (!db) return;
  await savePref(db, key, value);
  gotPrefs({ ...prefs, [key]: value });
}

export async function initSession(): Promise<void> {
  await loadAppearance();
  useSession.setState({ status: (await readVaultFile()) ? 'locked' : 'new' });
}

export function startNewVault(db: Db, dek: Buffer, recoveryKey: string): void {
  useSession.setState({ db: opened(db, dek), dek, newRecoveryKey: recoveryKey });
}

export function openWallet(): void {
  useSession.setState({ status: 'unlocked', newRecoveryKey: null });
}

export function unlocked(db: Db, dek: Buffer): void {
  useSession.setState({ status: 'unlocked', db: opened(db, dek), dek, lostDraft: null });
}

export async function lock(): Promise<void> {
  const { db, dek } = useSession.getState();
  if (!db) return; // nothing is open yet (still on Create vault)
  useSession.setState({ status: 'locked', db: null, dek: null, newRecoveryKey: null });
  await Promise.all([
    // A local copy still waiting for its 10 s is written before the DB closes.
    stopAutoBackup().then(() => db.closeAsync()),
    clearCopiedIfOurs(),
  ]);
  dek?.fill(0);
}

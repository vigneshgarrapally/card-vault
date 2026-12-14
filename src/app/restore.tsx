import { router } from 'expo-router';
import type { File } from 'expo-file-system';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  listLocalCopies,
  localCopyDate,
  pickBackupFile,
  readBackupFile,
  restoreInto,
  unlockBackup,
} from '@/backup/backup-files';
import type { BackupHeader } from '@/backup/format';
import { countDump, countsText } from '@/backup/vault-data';
import { WrongSecretError } from '@/crypto/key-wrap';
import { formatDayMonth } from '@/data/dates';
import { makeStyles, useTheme } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { ChevronIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { Segmented } from '@/ui/segmented';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { RouteGuard } from '@/vault/route-guard';
import { reloadPrefs, unlocked, useSession } from '@/vault/session';
import { createVaultFromBackup } from '@/vault/vault-service';

type Opened = Awaited<ReturnType<typeof unlockBackup>>;
type How = 'replace' | 'merge';

const HOW = [
  { value: 'replace', label: 'Replace everything' },
  { value: 'merge', label: 'Merge with this phone' },
] as const;

const summary = (o: Opened) => countsText(countDump(o.dump));

/** Restore from a .tijori file: into the open vault (Settings), or as a new vault (new phone). */
export default function RestoreRoute() {
  return (
    <RouteGuard allow={['new', 'unlocked']}>
      <RestoreScreen />
    </RouteGuard>
  );
}

function RestoreScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const isNew = useSession((s) => s.status === 'new');
  const [file, setFile] = useState<File | null>(null);
  const [header, setHeader] = useState<BackupHeader | null>(null);
  const [bad, setBad] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [useKey, setUseKey] = useState(false);
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [how, setHow] = useState<How>('replace');
  const [done, setDone] = useState<string | null>(null);
  const copies = isNew ? [] : listLocalCopies();

  async function use(f: File | null) {
    setChoosing(false);
    if (!f) return;
    opened?.dek.fill(0);
    setFile(f);
    setOpened(null);
    setSecret('');
    setError(null);
    try {
      setHeader(await readBackupFile(f));
      setBad(false);
    } catch {
      setHeader(null);
      setBad(true);
    }
  }

  async function open() {
    if (!header || !secret) return;
    setBusy(true);
    setError(null);
    try {
      setOpened(
        await unlockBackup(header, useKey ? { recoveryKey: secret } : { password: secret }),
      );
      setSecret('');
    } catch (e) {
      if (e instanceof WrongSecretError) {
        setError(
          useKey
            ? 'That recovery key doesn’t open this backup.'
            : 'That password doesn’t open this backup. Try the password you had when it was made, or the recovery key.',
        );
      } else {
        setBad(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (!opened) return;
    setBusy(true);
    try {
      const when = formatDayMonth(opened.createdAt);
      if (isNew) {
        const vault = await createVaultFromBackup(opened.keys, opened.dek, opened.dump);
        setDone(`Restored the backup from ${when}: ${summary(opened)}.`);
        unlocked(vault.db, vault.dek);
      } else {
        const { db, dek } = useSession.getState();
        if (!db || !dek) return;
        await restoreInto(db, dek, opened.dump, how);
        await reloadPrefs(); // the backup's settings may have come in
        opened.dek.fill(0);
        setDone(
          `${how === 'replace' ? 'Replaced with' : 'Merged in'} the backup from ${when}: ${summary(opened)}. What was on this phone before is saved as a local copy, in case you need it back.`,
        );
      }
    } catch {
      setError('Couldn’t restore it. Nothing on this phone was changed.');
      // A failed new vault may have zeroed the backup's key: open the backup again.
      if (isNew) setOpened(null);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.done}>
          <Text accessibilityRole="header" style={styles.title}>
            Backup restored
          </Text>
          <Text style={styles.lead}>{done}</Text>
          <Button
            label="Open the wallet"
            onPress={() => {
              router.dismissTo('/');
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Restore from a backup" leave="back" />
      <KeyboardForm contentContainerStyle={styles.body}>
        {file ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Backup file ${file.name}. Pick another`}
            onPress={() => {
              setChoosing(true);
            }}
            style={styles.file}
          >
            <View style={styles.fileText}>
              <Text style={styles.fileName} numberOfLines={1}>
                {file.name}
              </Text>
              <Text style={styles.fileHint}>
                {copies.length
                  ? 'Tap to pick another file or a copy on this phone'
                  : 'Tap to pick another file'}
              </Text>
            </View>
            <ChevronIcon color={colors.textMuted} />
          </Pressable>
        ) : (
          <>
            <Text style={styles.lead}>
              Pick a .tijori file you exported
              {copies.length ? ', or a copy kept on this phone' : ''}. It opens with the master
              password it was made with, or the recovery key.
            </Text>
            <Button
              label="Pick a backup file"
              onPress={() => {
                setChoosing(true);
              }}
            />
          </>
        )}

        {bad ? (
          <View style={styles.badBox}>
            <Text style={styles.badTitle}>This isn’t a backup this app can open</Text>
            <Text style={styles.lead}>
              It may be damaged, not a .tijori file, or made by a newer version of Tijori. Update
              the app, or pick another file.
            </Text>
            <Button
              variant="outline"
              label="Pick another file"
              onPress={() => {
                setChoosing(true);
              }}
            />
          </View>
        ) : null}

        {header && !bad && !opened ? (
          <>
            <TextField
              key={String(useKey)}
              label={useKey ? 'Recovery key' : 'Master password of that backup'}
              value={secret}
              onChangeText={setSecret}
              secret={!useKey}
              mono={useKey}
              error={error}
              onSubmitEditing={() => void open()}
            />
            <Button
              variant="text"
              label={useKey ? 'Use the master password instead' : 'Use the recovery key instead'}
              onPress={() => {
                setUseKey(!useKey);
                setSecret('');
                setError(null);
              }}
            />
            <Button
              label="Open backup"
              onPress={() => void open()}
              busy={busy}
              disabled={!secret}
            />
          </>
        ) : null}

        {opened ? (
          <>
            <Notice
              tone="accent"
              text={`Opened and checked · from ${formatDayMonth(opened.createdAt)}`}
            />
            <View style={styles.counts}>
              {Object.entries(countDump(opened.dump))
                .filter(([what, n]) => n > 0 || what !== 'gift_cards') // no gift cards: no tile
                .map(([what, n]) => (
                  <View key={what} style={styles.count}>
                    <Text style={styles.countN}>{n}</Text>
                    <Text style={styles.countLabel}>{what.replace('_', ' ')}</Text>
                  </View>
                ))}
            </View>
            {isNew ? null : (
              <>
                <Segmented label="How" value={how} options={HOW} onChange={setHow} />
                <Text style={styles.fileHint}>
                  What’s on this phone now is saved first, so you can undo this.
                </Text>
              </>
            )}
            {error ? <Notice tone="bad" text={error} /> : null}
            <Button label="Restore" onPress={() => void restore()} busy={busy} />
          </>
        ) : null}
      </KeyboardForm>

      <Sheet
        visible={choosing}
        title="Pick a backup"
        onClose={() => {
          setChoosing(false);
        }}
      >
        <Button label="Pick a file" onPress={() => void pickBackupFile().then(use)} />
        {copies.length ? <Text style={styles.fileHint}>Copies on this phone</Text> : null}
        {copies.map((c) => (
          <Pressable
            key={c.name}
            accessibilityRole="button"
            onPress={() => void use(c)}
            style={styles.copy}
          >
            <Text style={styles.copyText}>{localCopyDate(c).toLocaleString('en-IN')}</Text>
            <ChevronIcon color={colors.textMuted} />
          </Pressable>
        ))}
      </Sheet>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 16 },
  done: { flex: 1, justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontFamily: fonts.heading, fontSize: 26, color: c.text },
  lead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: c.textMuted },
  file: {
    minHeight: 64,
    borderRadius: 18,
    backgroundColor: c.surface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fileText: { flex: 1, gap: 2 },
  fileName: { fontFamily: fonts.mono, fontSize: 14, color: c.text },
  fileHint: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  badBox: { gap: 12, padding: 16, borderRadius: 18, backgroundColor: c.dangerSoft },
  badTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: c.danger },
  counts: { flexDirection: 'row', gap: 8 },
  count: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: c.surface,
  },
  countN: { fontFamily: fonts.heading, fontSize: 24, color: c.text },
  countLabel: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  copy: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  copyText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
}));

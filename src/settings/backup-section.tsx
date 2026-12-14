import { useState } from 'react';
import { Text } from 'react-native';

import { exportBackup } from '@/backup/backup-files';
import { exportStatus } from '@/backup/export-status';
import { countDump, countsText } from '@/backup/vault-data';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';
import { useSession } from '@/vault/session';

import { ActionBanner } from './action-banner';

type Result = { ok: true; name: string; counts: ReturnType<typeof countDump> } | { ok: false };

/** Top of Profile, only when the last export is over 30 days old (or there is none). */
export function ExportBanner({ last, onExport }: { last: Date | null; onExport: () => void }) {
  const s = exportStatus(last, new Date());
  if (!s.overdue) return null;
  return (
    <ActionBanner title={s.title} sub={s.sub} action="Export" label="Export" onPress={onExport} />
  );
}

/** Export runs from the Profile banner or the Backup page; both show the result in ExportSheet. */
export function useExport(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  async function run() {
    const { db, dek } = useSession.getState();
    if (!db || !dek) return;
    setResult(null);
    setBusy(true);
    try {
      const r = await exportBackup(db, dek);
      if (r) setResult({ ok: true, ...r });
    } catch {
      setResult({ ok: false });
    } finally {
      setBusy(false);
      onDone();
    }
  }
  return {
    busy,
    result,
    run,
    close: () => {
      setResult(null);
    },
  };
}

/** What an export did: the file and its counts, or why it failed. */
export function ExportSheet({ exp }: { exp: ReturnType<typeof useExport> }) {
  const styles = useStyles();
  const { result } = exp;
  return (
    <Sheet
      visible={result !== null}
      title={result?.ok ? 'Backup exported' : 'Backup not exported'}
      onClose={exp.close}
    >
      {result?.ok ? (
        <>
          <Text style={styles.body}>
            <Text style={styles.mono}>{result.name}</Text> is in the folder you picked. It holds{' '}
            {countsText(result.counts)}.
          </Text>
          <Text style={styles.small}>
            It opens with your master password or the recovery key. Copy it off the phone too, to a
            computer or a pen drive.
          </Text>
          <Button label="Done" onPress={exp.close} />
        </>
      ) : (
        <>
          <Text style={styles.body}>
            The file couldn’t be written; the folder may be full. No file was left behind. Free up
            some space, or pick another folder.
          </Text>
          <Button label="Pick another folder" onPress={() => void exp.run()} />
          <Button variant="text" label="Close" onPress={exp.close} />
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  small: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: c.text },
  mono: { fontFamily: fonts.mono },
}));

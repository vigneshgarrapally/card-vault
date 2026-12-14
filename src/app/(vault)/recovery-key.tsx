import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { readRecoveryKey } from '@/data/recovery-key';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { RecoveryKeyGrid } from '@/ui/recovery-key-grid';
import { fonts } from '@/ui/theme';
import { freshCheck } from '@/vault/fresh-check';
import { useSession } from '@/vault/session';

const SHOW_MS = 60_000;
const leave = () => {
  if (router.canGoBack()) router.back();
};

/** Shown after a fresh check, for 60 s. No copy button: the clipboard is shared with other apps. */
export default function RecoveryKeyView() {
  const styles = useStyles();
  const db = useSession((s) => s.db);
  const [key, setKey] = useState<string | null>(null);

  useEffect(() => {
    if (!db) return;
    const alive = { current: true };
    void (async () => {
      const k = (await freshCheck()) ? await readRecoveryKey(db) : null;
      if (!alive.current) return;
      if (k) setKey(k);
      else leave();
    })();
    return () => {
      alive.current = false;
    };
  }, [db]);

  // Hidden again after 60 s: leave the screen (locking unmounts it sooner).
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(leave, SHOW_MS);
    return () => {
      clearTimeout(t);
    };
  }, [key]);

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Recovery key" leave="back" />
      <View style={styles.body}>
        <Text style={styles.lead}>
          The only way in if the master password is forgotten. Keep it on paper, away from the
          phone.
        </Text>
        {key ? (
          <>
            <RecoveryKeyGrid recoveryKey={key} />
            <Text style={styles.hint}>Hides again in 60 s. There’s no copy button on purpose.</Text>
          </>
        ) : null}
        <Button label="Done" onPress={leave} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { gap: 18, paddingHorizontal: 16, paddingTop: 4 },
  lead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: c.textSoft },
  hint: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
}));

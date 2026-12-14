import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { copyAndClearLater } from '@/lib/clipboard';
import { printRecoveryKey } from '@/lib/print-recovery-key';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { CheckRow } from '@/ui/check-row';
import { RecoveryKeyGrid } from '@/ui/recovery-key-grid';
import { fonts } from '@/ui/theme';
import { openWallet, useSession } from '@/vault/session';

export default function RecoveryKeyScreen() {
  const styles = useStyles();
  const recoveryKey = useSession((s) => s.newRecoveryKey);
  const [stored, setStored] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!recoveryKey) return <Redirect href="/" />;

  return (
    <SafeAreaView style={styles.screen}>
      {/* No back arrow: the vault exists now, and going back would offer to create it twice. */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Create vault</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.intro}>
          <Text style={styles.step}>Step 2 of 2</Text>
          <Text accessibilityRole="header" style={styles.title}>
            Save your recovery key
          </Text>
          <Text style={styles.lead}>
            Forget the master password and this key still opens your backup. Lose both and nobody
            can get the data back.
          </Text>
        </View>
        <RecoveryKeyGrid recoveryKey={recoveryKey} />
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button
              variant="outline"
              label="Save as PDF to print"
              onPress={() => void printRecoveryKey(recoveryKey)}
            />
          </View>
          <View style={styles.action}>
            <Button
              variant="outline"
              label={copied ? 'Copied' : 'Copy key'}
              onPress={() => {
                void copyAndClearLater(recoveryKey).then(() => {
                  setCopied(true);
                });
              }}
            />
          </View>
        </View>
        <CheckRow
          label="I’ve stored it somewhere off this phone"
          checked={stored}
          onChange={setStored}
        />
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Open my wallet" onPress={openWallet} disabled={!stored} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  header: { height: 64, justifyContent: 'center', paddingHorizontal: 16 },
  headerTitle: { fontSize: 22, fontFamily: fonts.heading, color: c.text },
  body: { gap: 18, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 24 },
  intro: { gap: 8 },
  step: { fontSize: 13, fontFamily: fonts.bodySemi, color: c.accentText },
  title: { fontSize: 28, fontFamily: fonts.heading, letterSpacing: -0.56, color: c.text },
  lead: { fontSize: 15, lineHeight: 22, fontFamily: fonts.body, color: c.textSoft },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  footer: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 28 },
}));

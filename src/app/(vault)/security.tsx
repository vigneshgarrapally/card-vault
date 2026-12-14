import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Prefs } from '@/data/prefs';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Header } from '@/ui/header';
import { FingerprintIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { Section } from '@/ui/section';
import { Segmented } from '@/ui/segmented';
import { SwitchRow } from '@/ui/switch-row';
import { fonts } from '@/ui/theme';
import { canUseFingerprint } from '@/vault/fingerprint-key';
import { setPref, useSession } from '@/vault/session';
import { isFingerprintOn, turnOffFingerprint, turnOnFingerprint } from '@/vault/vault-service';

const LOCK_DELAYS = [
  { value: '0', label: 'Instantly' },
  { value: '30000', label: '30 s' },
  { value: '60000', label: '1 min' },
  { value: '300000', label: '5 min' },
] as const;

/** Profile → Security: fingerprint, auto-lock, screenshots, master password, recovery key. */
export default function SecurityScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const prefs = useSession((s) => s.prefs);
  const [hasFingerprint, setHasFingerprint] = useState(false);
  const [fingerprint, setFingerprint] = useState(false);

  useEffect(() => {
    void canUseFingerprint().then(setHasFingerprint);
    void isFingerprintOn().then(setFingerprint);
  }, []);

  const toggleFingerprint = useCallback(async (on: boolean) => {
    const { dek } = useSession.getState();
    if (on && dek) setFingerprint(await turnOnFingerprint(dek));
    else if (!on) {
      await turnOffFingerprint();
      setFingerprint(false);
    }
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Security" subtitle="Unlock, locking and your keys" leave="back" />
      <ScrollView contentContainerStyle={styles.body}>
        <Section title="Unlock and lock">
          {hasFingerprint ? (
            <SwitchRow
              label="Unlock with fingerprint"
              hint="The master password always works too."
              value={fingerprint}
              onChange={(on) => void toggleFingerprint(on)}
            />
          ) : null}
          <View style={styles.block}>
            <Text style={styles.rowLabel}>Lock after leaving the app</Text>
            <Segmented
              label="Lock after leaving the app"
              value={String(prefs.lockDelayMs) as (typeof LOCK_DELAYS)[number]['value']}
              options={LOCK_DELAYS}
              onChange={(v) => void setPref('lockDelayMs', Number(v) as Prefs['lockDelayMs'])}
            />
          </View>
          <SwitchRow
            last
            label="Hide from screenshots"
            hint="Also blanks the app in recent apps."
            value={prefs.hideScreens}
            onChange={(on) => void setPref('hideScreens', on)}
          />
        </Section>
        <View style={styles.group}>
          <Section title="Keys">
            <NavRow
              label="Change master password"
              onPress={() => {
                router.push('/change-password');
              }}
            />
            <NavRow
              last
              label="Show recovery key"
              summary={`Asks for your ${fingerprint ? 'fingerprint' : 'master password'}`}
              icon={<FingerprintIcon size={18} color={colors.accentText} />}
              onPress={() => {
                router.push('/recovery-key');
              }}
            />
          </Section>
          <Text style={styles.note}>
            Changing the master password keeps your recovery key and data as they are.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  group: { gap: 8 },
  block: { paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.divider },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  note: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
}));

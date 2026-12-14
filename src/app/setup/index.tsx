import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { CheckRow } from '@/ui/check-row';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { VaultBadge } from '@/ui/vault-badge';
import { canUseFingerprint } from '@/vault/fingerprint-key';
import { checkNewPassword } from '@/vault/password-rules';
import { startNewVault, useSession } from '@/vault/session';
import { createVault, turnOnFingerprint } from '@/vault/vault-service';

export default function CreateVaultScreen() {
  const styles = useStyles();
  const created = useSession((s) => s.newRecoveryKey !== null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hasFingerprint, setHasFingerprint] = useState(false);
  const [fingerprint, setFingerprint] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void canUseFingerprint().then(setHasFingerprint);
  }, []);

  async function next() {
    const problem = checkNewPassword(password, confirm);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const { db, recoveryKey, dek } = await createVault(password);
      startNewVault(db, dek, recoveryKey);
      if (hasFingerprint && fingerprint) await turnOnFingerprint(dek);
      router.replace('/setup/recovery');
    } catch {
      setError('Couldn’t create the vault. Try again.');
      setBusy(false);
    }
  }

  // Back from the recovery screen: the vault already exists, so don't offer to create it again.
  if (created) return <Redirect href="/setup/recovery" />;
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardForm
        contentContainerStyle={styles.body}
        footer={
          <View style={styles.footer}>
            <Button label="Next: recovery key" onPress={() => void next()} busy={busy} />
            <Button
              variant="text"
              label="Restore from a backup instead"
              onPress={() => {
                router.push('/restore');
              }}
            />
          </View>
        }
      >
        <VaultBadge size={64} />
        <View style={styles.intro}>
          <Text style={styles.step}>Step 1 of 2</Text>
          <Text accessibilityRole="header" style={styles.title}>
            Create your vault
          </Text>
          <Text style={styles.lead}>
            One master password locks every card and account. It never leaves this phone.
          </Text>
        </View>
        <TextField
          label="Master password"
          hint="A short sentence is easier to remember than symbols."
          value={password}
          onChangeText={setPassword}
          secret
          autoFocus
        />
        <TextField
          label="Type it again"
          value={confirm}
          onChangeText={setConfirm}
          secret
          error={error}
          onSubmitEditing={() => void next()}
        />
        {hasFingerprint ? (
          <CheckRow
            label="Also unlock with fingerprint"
            checked={fingerprint}
            onChange={setFingerprint}
          />
        ) : null}
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { gap: 20, paddingTop: 40, paddingHorizontal: 24, paddingBottom: 12 },
  intro: { gap: 8 },
  step: { fontSize: 13, fontFamily: fonts.bodySemi, color: c.accentText },
  title: { fontSize: 30, fontFamily: fonts.heading, letterSpacing: -0.6, color: c.text },
  lead: { fontSize: 15, lineHeight: 22, fontFamily: fonts.body, color: c.textMuted },
  footer: { paddingTop: 12, paddingHorizontal: 24, paddingBottom: 28 },
}));

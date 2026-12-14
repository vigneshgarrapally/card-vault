import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { Notice } from '@/ui/notice';
import { TextField } from '@/ui/text-field';

import { checkNewPassword } from '@/vault/password-rules';
import { useSession } from '@/vault/session';
import { unlockMessage } from '@/vault/unlock-message';
import { changeMasterPassword } from '@/vault/vault-service';

/** Re-wraps the data key under the new password; nothing else is re-encrypted. */
export default function ChangePasswordScreen() {
  const styles = useStyles();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function change() {
    const problem = checkNewPassword(next, again);
    setNewError(problem);
    const { dek } = useSession.getState();
    if (problem || !current || !dek) return;
    setBusy(true);
    try {
      const r = await changeMasterPassword(dek, current, next);
      if (!r.ok) {
        setCurrent('');
        setCurrentError(unlockMessage('password', r.reason, r.retryAt, Date.now()));
        return;
      }
      Alert.alert(
        'Password changed',
        'Use the new password from now on. New backups open with it or the recovery key.',
      );
      router.back();
    } catch {
      setCurrentError('Couldn’t change it. Your old password still works.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Change master password" leave="close" />
      <KeyboardForm
        contentContainerStyle={styles.body}
        footer={
          <View style={styles.footer}>
            <Button
              label="Change password"
              onPress={() => void change()}
              busy={busy}
              disabled={!current || !next || !again}
            />
          </View>
        }
      >
        <TextField
          label="Current password"
          value={current}
          onChangeText={setCurrent}
          secret
          autoFocus
          error={currentError}
        />
        <TextField
          label="New password"
          hint="At least 8 characters. A short sentence is easiest to remember."
          value={next}
          onChangeText={setNext}
          secret
        />
        <TextField
          label="Type it again"
          hint={again && again === next ? 'Matches' : undefined}
          value={again}
          onChangeText={setAgain}
          secret
          error={newError}
          onSubmitEditing={() => void change()}
        />
        <Notice
          tone="muted"
          text="Your recovery key stays the same. Backups made before today still open with the old password or the recovery key."
        />
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { gap: 18, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
}));

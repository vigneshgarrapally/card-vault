import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';

import { closePasswordPrompt, usePasswordPrompt } from './fresh-check';
import { unlockMessage } from './unlock-message';
import { checkPassword } from './vault-service';

/** The master-password fresh check, mounted once inside the unlocked part of the app. */
export function PasswordPrompt() {
  const styles = useStyles();
  const open = usePasswordPrompt((s) => s.resolve !== null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Locking unmounts this: a pending check must fail, not hang.
  useEffect(
    () => () => {
      closePasswordPrompt(false);
    },
    [],
  );

  function close(ok: boolean) {
    setPassword('');
    setError(null);
    setBusy(false);
    closePasswordPrompt(ok);
  }

  async function submit() {
    if (!password) return;
    setBusy(true);
    const r = await checkPassword(password);
    if (r.ok) {
      close(true);
      return;
    }
    setPassword('');
    setBusy(false);
    setError(unlockMessage('password', r.reason, r.retryAt, Date.now()));
  }

  return (
    <Sheet
      visible={open}
      title="Confirm it’s you"
      onClose={() => {
        close(false);
      }}
    >
      <Text style={styles.lead}>Enter your master password to see or copy this.</Text>
      <TextField
        label="Master password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={() => void submit()}
        secret
        autoFocus
        error={error}
      />
      <View style={styles.actions}>
        <Button label="Confirm" onPress={() => void submit()} busy={busy} disabled={!password} />
        <Button
          variant="text"
          label="Cancel"
          onPress={() => {
            close(false);
          }}
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  lead: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: c.textSoft },
  actions: { gap: 8 },
}));

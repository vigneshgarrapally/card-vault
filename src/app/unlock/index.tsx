import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { normalizeRecoveryKey } from '@/crypto/recovery-key';
import { makeStyles, useTheme } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { FingerprintIcon } from '@/ui/icons';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { VaultBadge } from '@/ui/vault-badge';
import { Notice } from '@/ui/notice';
import { unlocked, useSession } from '@/vault/session';
import { unlockMessage } from '@/vault/unlock-message';
import { isFingerprintOn, unlock, unlockWithFingerprint } from '@/vault/vault-service';

type Mode = 'password' | 'recovery';

const countdown = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
};

export default function UnlockScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const [mode, setMode] = useState<Mode>('password');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fingerprintOn, setFingerprintOn] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [notice, setNotice] = useState<string | null>(null);
  const lostDraft = useSession((s) => s.lostDraft);
  const waiting = retryAt > now;

  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(t);
    };
  }, [waiting]);

  useEffect(() => {
    void isFingerprintOn().then(setFingerprintOn);
  }, []);

  function switchMode() {
    setMode(mode === 'password' ? 'recovery' : 'password');
    setSecret('');
    setError(null);
  }

  async function submit() {
    if (!secret) return;
    // A key that can't be valid is a typing slip: say so, and don't count it as a wrong try.
    if (mode === 'recovery' && !normalizeRecoveryKey(secret)) {
      setError('That’s not a full recovery key. It’s 6 groups of 4 letters and numbers.');
      return;
    }
    setBusy(true);
    const result = await unlock(
      mode === 'password' ? { password: secret } : { recoveryKey: secret },
    );
    if (result.ok) {
      unlocked(result.db, result.dek);
      return;
    }
    setSecret('');
    setRetryAt(result.retryAt);
    setNow(Date.now());
    setError(unlockMessage(mode, result.reason, result.retryAt, Date.now()));
    setBusy(false);
  }

  async function unlockByFingerprint() {
    setError(null);
    const result = await unlockWithFingerprint();
    if (result.ok) {
      unlocked(result.db, result.dek);
    } else if (result.reason === 'changed') {
      setFingerprintOn(false);
      setNotice(
        'Fingerprints on this phone changed, so fingerprint unlock is off. Unlock with your password, then turn it back on in Settings.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardForm contentContainerStyle={styles.grow}>
        <View style={styles.hero}>
          <VaultBadge size={88} />
          <Text accessibilityRole="header" style={styles.title}>
            Tijori
          </Text>
          <Text style={styles.locked}>Locked</Text>
        </View>
        <View style={styles.form}>
          {lostDraft ? (
            <Notice
              tone="muted"
              text={`The vault locked while you were adding ${lostDraft === 'account' ? 'an' : 'a'} ${lostDraft}. It wasn’t saved; nothing is kept while locked.`}
            />
          ) : null}
          {notice ? <Notice tone="warn" text={notice} /> : null}
          <TextField
            key={mode}
            label={mode === 'password' ? 'Master password' : 'Recovery key'}
            value={secret}
            onChangeText={setSecret}
            onSubmitEditing={() => void submit()}
            secret={mode === 'password'}
            mono={mode === 'recovery'}
            error={error}
          />
          <Button
            label={waiting ? `Unlock in ${countdown(retryAt - now)}` : 'Unlock'}
            onPress={() => void submit()}
            busy={busy}
            disabled={!secret || waiting}
          />
          {fingerprintOn && mode === 'password' ? (
            <Button
              variant="outline"
              label="Use fingerprint"
              icon={<FingerprintIcon color={colors.text} />}
              onPress={() => void unlockByFingerprint()}
            />
          ) : null}
          <Button
            variant="text"
            label={
              mode === 'password'
                ? 'Forgot the password? Use your recovery key'
                : 'Use the master password instead'
            }
            onPress={switchMode}
          />
        </View>
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  grow: { flexGrow: 1 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  title: { fontSize: 32, fontFamily: fonts.heading, color: c.text },
  locked: { fontSize: 15, fontFamily: fonts.body, color: c.textMuted },
  form: { gap: 12, paddingHorizontal: 24, paddingBottom: 28 },
}));

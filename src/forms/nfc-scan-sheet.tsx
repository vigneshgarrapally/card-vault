import { useEffect, useEffectEvent, useState } from 'react';
import { Text, View } from 'react-native';

import type { CardRead } from '@/nfc/emv';
import { openNfcSettings, scanCard, stopScan, type ScanResult } from '@/nfc/scan-card';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { ContactlessIcon } from '@/ui/icons';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';

type Problem = Exclude<Extract<ScanResult, { ok: false }>['reason'], 'cancelled'>;

const MESSAGE: Record<Problem, string> = {
  unsupported: 'This phone has no NFC. Type the card details instead.',
  off: 'NFC is off. Turn it on in the phone’s settings, then try again.',
  failed:
    'Couldn’t read this card. Hold it still, flat against the back of the phone, and try again.',
  blocked:
    'This card doesn’t let phones read it. Type the details instead. (Using the chip once at an ATM after turning contactless on can change this.)',
};

interface Props {
  onRead: (card: CardRead) => void;
  onClose: () => void;
}

/** Waits for a card held to the phone. Mount it only while open. */
export function NfcScanSheet({ onRead, onClose }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const finished = useEffectEvent((r: ScanResult) => {
    if (r.ok) onRead(r.card);
    else if (r.reason === 'cancelled') onClose();
    else {
      setProblem(r.reason);
      setDetail(r.reason === 'failed' || r.reason === 'blocked' ? r.detail : null);
    }
  });

  // Runs again for "Try again" (attempt changes).
  useEffect(() => {
    let live = true;
    void scanCard().then((r) => {
      if (live) finished(r);
    });
    return () => {
      live = false;
      void stopScan();
    };
  }, [attempt]);

  return (
    <Sheet visible title="Tap your card" onClose={onClose}>
      <View style={styles.hero}>
        <ContactlessIcon size={56} color={problem ? colors.textMuted : colors.accentText} />
        <Text accessibilityLiveRegion="polite" style={[styles.text, problem && styles.problem]}>
          {problem
            ? MESSAGE[problem]
            : 'Hold the card flat against the back of the phone until the details appear.'}
        </Text>
        {!problem ? (
          <Text style={styles.note}>Reads the number and expiry only. Nothing is charged.</Text>
        ) : null}
        {detail ? (
          <Text selectable style={styles.detail}>
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        {problem === 'failed' || problem === 'blocked' ? (
          <Button
            label="Try again"
            onPress={() => {
              setProblem(null);
              setDetail(null);
              setAttempt((a) => a + 1);
            }}
          />
        ) : null}
        {problem === 'off' ? (
          <Button label="Open NFC settings" onPress={() => void openNfcSettings()} />
        ) : null}
        <Button variant="text" label="Cancel" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  hero: { alignItems: 'center', gap: 14, paddingVertical: 12 },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: c.text,
    textAlign: 'center',
  },
  problem: { color: c.danger },
  detail: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: c.textMuted },
  note: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted, textAlign: 'center' },
  actions: { gap: 8 },
}));

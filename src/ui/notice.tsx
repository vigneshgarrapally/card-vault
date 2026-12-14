import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from './appearance';
import { fonts, type Palette } from './theme';

/** The lime strip: "Number shown · hides again in 25 s", copy confirmations. */
type Tone = 'accent' | 'warn' | 'bad' | 'muted';

const TONES = {
  accent: ['accentSoft', 'accentText'],
  warn: ['warnSoft', 'warn'],
  bad: ['dangerSoft', 'danger'],
  muted: ['chip', 'textSoft'],
} as const satisfies Record<Tone, readonly [keyof Palette, keyof Palette]>;

/** A coloured strip. Lime for confirmations, orange for warnings, red for problems. */
export function Notice({
  text,
  action,
  tone = 'accent',
}: {
  text: string;
  action?: ReactNode;
  tone?: Tone;
}) {
  const colors = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: colors[bg] }]}>
      <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors[fg] }]}>
        {text}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  text: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
});

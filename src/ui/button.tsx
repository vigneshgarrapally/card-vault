import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { fonts } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'text' | 'danger' | 'dangerOutline';
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
}

export function Button({ label, onPress, variant = 'primary', disabled, busy, icon }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const off = disabled === true || busy === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: busy === true }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        off && styles.off,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator
          color={LABEL[variant] === 'labelPrimary' ? colors.onAccent : colors.text}
        />
      ) : (
        <>
          {icon}
          <Text style={[styles.label, styles[LABEL[variant]]]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primary: { height: 56, borderRadius: 28, backgroundColor: c.accent },
  outline: { height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: c.border },
  text: { minHeight: 44, paddingHorizontal: 8 },
  danger: { height: 52, borderRadius: 26, backgroundColor: c.danger },
  dangerOutline: { height: 52, borderRadius: 26, borderWidth: 1, borderColor: c.dangerBorder },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  label: { fontSize: 16 },
  labelPrimary: { color: c.onAccent, fontFamily: fonts.bodySemi },
  labelPlain: { color: c.text, fontFamily: fonts.bodyMedium, fontSize: 15 },
  labelDanger: { color: c.danger, fontFamily: fonts.bodySemi, fontSize: 15 },
}));

const LABEL = {
  primary: 'labelPrimary',
  danger: 'labelPrimary',
  outline: 'labelPlain',
  text: 'labelPlain',
  dangerOutline: 'labelDanger',
} as const;

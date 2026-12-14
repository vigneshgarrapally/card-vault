import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

interface Props {
  label: string;
  accessibilityLabel: string;
  icon: ReactNode;
  onPress: () => void;
  /** Lime tint: the action asks for a fingerprint first. */
  guarded?: boolean;
}

/** The square copy buttons under the card. */
export function TileButton({ label, accessibilityLabel, icon, onPress, guarded }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, guarded && styles.guarded, pressed && styles.pressed]}
    >
      {icon}
      <Text style={[styles.label, guarded && styles.labelGuarded]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  tile: {
    flex: 1,
    height: 64,
    borderRadius: 16,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  guarded: { backgroundColor: c.accentSoft },
  pressed: { opacity: 0.75 },
  label: { fontFamily: fonts.bodySemi, fontSize: 12, color: c.text },
  labelGuarded: { color: c.accentText },
}));

import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { makeStyles } from './appearance';

interface Props {
  label: string;
  onPress: () => void;
  children: ReactNode;
  /** Filled round chip (row actions) instead of a bare header button. */
  filled?: boolean;
}

export function IconButton({ label, onPress, children, filled }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [filled ? styles.filled : styles.bare, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  bare: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  filled: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
}));

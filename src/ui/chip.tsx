import { Pressable, Text } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** The dashed "+ Add" chip. */
  add?: boolean;
  accessibilityLabel?: string;
  /** 44 px tall (the wallet's person chips). */
  large?: boolean;
}

export function Chip({ label, onPress, selected = false, add, accessibilityLabel, large }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[styles.chip, large && styles.large, selected && styles.on, add && styles.add]}
    >
      <Text style={[styles.label, selected && styles.labelOn, add && styles.labelAdd]}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.border,
    justifyContent: 'center',
  },
  large: { height: 44, borderRadius: 22, paddingHorizontal: 16 },
  on: { backgroundColor: c.accent, borderColor: c.accentText },
  add: { borderStyle: 'dashed', borderColor: c.borderStrong },
  label: { fontFamily: fonts.body, fontSize: 14, color: c.text },
  labelOn: { fontFamily: fonts.bodySemi, color: c.onAccent },
  labelAdd: { color: c.textMuted },
}));

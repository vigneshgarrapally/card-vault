import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { CheckIcon } from './icons';
import { fonts } from './theme';

interface Props {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

export function CheckRow({ label, checked, onChange }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => {
        onChange(!checked);
      }}
      style={styles.row}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? <CheckIcon color={colors.onAccent} /> : null}
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: c.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: c.accent, borderColor: c.accentText },
  label: { flex: 1, fontSize: 15, fontFamily: fonts.body, color: c.text },
}));

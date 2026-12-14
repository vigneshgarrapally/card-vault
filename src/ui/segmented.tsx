import { Pressable, Text, View } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}

/** Two-way toggle (Credit | Debit). */
export function Segmented<T extends string>({ label, value, options, onChange }: Props<T>) {
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((o, i) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityLabel={o.label}
          accessibilityState={{ selected: o.value === value }}
          onPress={() => {
            onChange(o.value);
          }}
          style={[styles.option, i > 0 && styles.divider, o.value === value && styles.on]}
        >
          <Text style={[styles.text, o.value === value && styles.textOn]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  group: {
    flexDirection: 'row',
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  divider: { borderLeftWidth: 1, borderLeftColor: c.border },
  on: { backgroundColor: c.accentSoft },
  text: { fontFamily: fonts.bodyMedium, fontSize: 14, color: c.text },
  textOn: { fontFamily: fonts.bodySemi, color: c.accentText },
}));

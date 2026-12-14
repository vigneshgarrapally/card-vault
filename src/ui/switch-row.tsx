import { Pressable, Text, View } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

interface Props {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  /** No divider under the last row of a section. */
  last?: boolean;
}

export function SwitchRow({ label, hint, value, onChange, last }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => {
        onChange(!value);
      }}
      style={[styles.row, !last && styles.divider]}
    >
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  hint: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: c.borderStrong,
    padding: 4,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: c.accent, borderColor: c.accentText, alignItems: 'flex-end' },
  thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: c.textMuted },
  thumbOn: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.onAccent },
}));

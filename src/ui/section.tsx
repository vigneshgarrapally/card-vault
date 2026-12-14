import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { ChevronIcon } from './icons';
import { fonts } from './theme';

/** A group: optional small caps heading over a rounded surface. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      {title ? (
        <Text accessibilityRole="header" style={styles.heading}>
          {title.toUpperCase()}
        </Text>
      ) : null}
      <View style={styles.box}>{children}</View>
    </View>
  );
}

interface RowProps {
  label: string;
  value: string;
  mono?: boolean;
  /** e.g. orange for an expiry that is close. */
  valueColor?: string;
  last?: boolean;
  /** Actions on the right (copy, show…). */
  right?: ReactNode;
  /** Makes the whole row a link with a chevron. */
  onPress?: () => void;
}

export function InfoRow({ label, value, mono, valueColor, last, right, onPress }: RowProps) {
  const colors = useTheme();
  const styles = useStyles();
  const body = (
    <>
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        <Text
          style={[styles.value, mono && styles.mono, valueColor ? { color: valueColor } : null]}
        >
          {value}
        </Text>
      </View>
      {right}
      {onPress ? <ChevronIcon color={colors.textMuted} /> : null}
    </>
  );
  const style = [styles.row, !last && styles.divider];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={style}
    >
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}

const useStyles = makeStyles((c) => ({
  section: { gap: 8 },
  heading: {
    marginHorizontal: 4,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    color: c.textMuted,
  },
  box: { backgroundColor: c.surface, borderRadius: 18, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  text: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  value: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  mono: { fontFamily: fonts.mono },
}));

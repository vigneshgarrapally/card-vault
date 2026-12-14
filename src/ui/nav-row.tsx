import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { ChevronIcon } from './icons';
import { fonts } from './theme';

interface Props {
  label: string;
  /** Status line under the label; also read out after the label. */
  summary?: string;
  onPress: () => void;
  last?: boolean;
  /** Replaces the chevron (e.g. a fingerprint for rows that ask for one). */
  icon?: ReactNode;
  /** Summary on the right, before the chevron, instead of under the label. */
  inline?: boolean;
}

/** A row that opens another page: label, a one-line summary and a chevron. */
export function NavRow({ label, summary, onPress, last, icon, inline }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={summary ? `${label}, ${summary}` : label}
      onPress={onPress}
      style={[styles.row, !last && styles.divider]}
    >
      <View style={styles.text}>
        <Text style={[styles.label, inline && styles.labelInline]}>{label}</Text>
        {summary && !inline ? <Text style={styles.summary}>{summary}</Text> : null}
      </View>
      {summary && inline ? <Text style={styles.summary}>{summary}</Text> : null}
      {icon ?? <ChevronIcon color={colors.textMuted} />}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  text: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  labelInline: { fontFamily: fonts.bodyMedium },
  summary: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
}));

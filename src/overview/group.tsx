import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/ui/appearance';
import { ChevronIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

type Tone = 'bad' | 'warn' | 'muted';

interface Props {
  title: string;
  tone?: Tone;
  /** A line under the heading (e.g. "2 cards · ₹1,800 left …"). */
  note?: string;
  /** Foldable groups start folded or open; others always show their rows. */
  fold?: 'open' | 'folded';
  children: ReactNode;
}

/** One Overview group: a heading (a fold button when foldable) over its rows. */
export function Group({ title, tone = 'muted', note, fold, children }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(fold !== 'folded');
  const color = { bad: colors.danger, warn: colors.warn, muted: colors.textMuted }[tone];
  return (
    <View style={styles.group}>
      {fold ? (
        <Pressable
          accessibilityRole="header"
          accessibilityLabel={`${title}, ${open ? 'open' : 'folded'}`}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setOpen(!open);
          }}
          style={styles.foldRow}
        >
          <Text style={[styles.title, { color }]}>{title}</Text>
          <View style={open && styles.down}>
            <ChevronIcon size={16} color={color} />
          </View>
        </Pressable>
      ) : (
        <Text accessibilityRole="header" style={[styles.title, styles.plain, { color }]}>
          {title}
        </Text>
      )}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {open ? children : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  group: { gap: 6 },
  title: { fontFamily: fonts.bodySemi, fontSize: 13 },
  plain: { marginHorizontal: 4 },
  foldRow: {
    minHeight: 44,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  down: { transform: [{ rotate: '90deg' }] },
  note: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
}));

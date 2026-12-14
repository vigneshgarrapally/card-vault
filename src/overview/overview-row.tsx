import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { OverviewRow } from '@/data/overview';
import { makeStyles, useTheme } from '@/ui/appearance';
import { CreditCardIcon, DebitRowIcon, GiftIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

const ICON = { credit: CreditCardIcon, debit: DebitRowIcon, gift: GiftIcon };

/** A card or gift card on Overview: tile, name ••last4, second line; Mark paid when it's due. */
function Row({ row, onMark }: { row: OverviewRow; onMark: (r: OverviewRow) => void }) {
  const colors = useTheme();
  const styles = useStyles();
  const Icon = ICON[row.kind];
  const tint = { credit: colors.badgeCredit, debit: colors.badgeDebit, gift: colors.warnSoft }[
    row.kind
  ];
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={row.label}
        onPress={() => {
          router.push(row.href);
        }}
        style={styles.open}
      >
        <View style={[styles.tile, { backgroundColor: tint }]}>
          <Icon size={24} color={colors.badgeText} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>
            {row.title}
            {row.last4 ? <Text style={styles.last4}>{` ••${row.last4}`}</Text> : null}
          </Text>
          <Text style={styles.sub}>
            {row.parts.map((p, i) => (
              <Fragment key={p.text}>
                {i > 0 ? ' · ' : ''}
                <Text
                  style={p.tone === 'bad' ? styles.bad : p.tone === 'warn' ? styles.warn : null}
                >
                  {p.text}
                </Text>
              </Fragment>
            ))}
          </Text>
        </View>
      </Pressable>
      {row.mark ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={row.mark.label}
          onPress={() => {
            onMark(row);
          }}
          style={styles.mark}
        >
          <Text style={styles.markText}>Mark paid</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Rows in one rounded surface, divided by lines. */
export function RowList({
  rows,
  onMark = () => undefined,
}: {
  rows: readonly OverviewRow[];
  onMark?: (r: OverviewRow) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.box}>
      {rows.map((r, i) => (
        <Fragment key={r.key}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <Row row={r} onMark={onMark} />
        </Fragment>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: { backgroundColor: c.surface, borderRadius: 18, paddingHorizontal: 16 },
  divider: { height: 1, backgroundColor: c.divider },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  last4: { fontFamily: fonts.mono, fontSize: 13, color: c.textMuted },
  sub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  warn: { fontFamily: fonts.bodySemi, color: c.warn },
  bad: { fontFamily: fonts.bodySemi, color: c.danger },
  mark: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: c.accent,
    justifyContent: 'center',
  },
  markText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.onAccent },
}));

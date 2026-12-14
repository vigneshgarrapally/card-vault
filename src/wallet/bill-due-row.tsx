import { Pressable, Text, View } from 'react-native';

import { formatDayMonth } from '@/data/dates';
import { makeStyles, useTheme } from '@/ui/appearance';
import { CheckIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

interface Props {
  due: Date;
  days: number;
  paid: boolean;
  /** The next statement, for "Next bill after the … statement"; null when no statement day. */
  nextStatement: Date | null;
  /** Missing on add-on cards: they show their primary's bill without controls. */
  onToggle?: () => void;
}

const when = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${String(days)} days`;

/** The card page's "Next payment due" row with Mark paid, or "Paid for …" with Undo. */
export function BillDueRow({ due, days, paid, nextStatement, onToggle }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const date = formatDayMonth(due);
  if (paid) {
    return (
      <View style={[styles.row, styles.divider]}>
        <View style={styles.check}>
          <CheckIcon size={16} color={colors.accentText} />
        </View>
        <View style={styles.text}>
          <Text style={styles.value}>Paid for {date}</Text>
          {nextStatement ? (
            <Text style={styles.label}>
              Next bill after the {formatDayMonth(nextStatement)} statement
            </Text>
          ) : null}
        </View>
        {onToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Undo: mark the ${date} bill not paid`}
            onPress={onToggle}
            style={styles.undo}
          >
            <Text style={styles.undoText}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  // A passed due date that was never marked stays overdue until it is (Bills decision).
  const late = days < 0;
  return (
    <View style={[styles.row, styles.divider]}>
      <View style={styles.text}>
        <Text style={[styles.label, late && styles.overdue]}>
          {late
            ? `Payment overdue · ${String(-days)} ${days === -1 ? 'day' : 'days'}`
            : `Next payment due${days <= 7 ? ` · ${when(days)}` : ''}`}
        </Text>
        <Text style={styles.value}>
          {date} · <Text style={late ? styles.overdue : styles.unpaid}>not paid yet</Text>
        </Text>
      </View>
      {onToggle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mark the ${date} bill paid`}
          onPress={onToggle}
          style={styles.markPaid}
        >
          <CheckIcon size={16} color={colors.onAccent} />
          <Text style={styles.markPaidText}>Mark paid</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  text: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  value: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  unpaid: { color: c.warn },
  overdue: { color: c.danger },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markPaid: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: c.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  markPaidText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.onAccent },
  undo: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  undoText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
}));

import { Pressable, Text, View } from 'react-native';

import type { HistoryCell, PaymentHistory } from '@/data/bill-status';
import { monthName } from '@/data/dates';
import { cellLabel } from '@/data/history-text';
import { makeStyles } from '@/ui/appearance';
import { fonts } from '@/ui/theme';

import { StatusMark } from './status-mark';

interface Props {
  years: PaymentHistory['years'];
  selected: HistoryCell | null;
  onSelect: (c: HistoryCell) => void;
}

/** Year rows, oldest first, each as two rows of six months so cells stay ≥ 44 px (design O5). */
export function HistoryGrid({ years, selected, onSelect }: Props) {
  const styles = useStyles();
  return (
    <View accessibilityLabel="Bills by month, oldest year first" style={styles.box}>
      {years.map(({ year, cells }) => (
        <View key={year} style={styles.year}>
          <Text accessibilityRole="header" style={styles.yearTitle}>
            {year}
          </Text>
          {[cells.slice(0, 6), cells.slice(6)].map((row, r) => (
            <View key={r} style={styles.row}>
              {row.map((c) => {
                const on = selected?.due.getTime() === c.due.getTime();
                return (
                  <Pressable
                    key={c.due.getTime()}
                    accessibilityRole="button"
                    accessibilityLabel={cellLabel(c)}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      onSelect(c);
                    }}
                    style={[styles.cell, on && styles.cellOn]}
                  >
                    <Text style={styles.month}>{monthName(c.due.getMonth() + 1)}</Text>
                    <StatusMark status={c.status} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: {
    backgroundColor: c.surface,
    borderRadius: 18,
    paddingTop: 12,
    paddingHorizontal: 12,
    paddingBottom: 14,
    gap: 12,
  },
  year: { gap: 4 },
  yearTitle: {
    marginHorizontal: 4,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: c.textMuted,
  },
  row: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cellOn: { borderColor: c.text, backgroundColor: c.barLine },
  month: { fontFamily: fonts.body, fontSize: 11, color: c.textMuted },
}));

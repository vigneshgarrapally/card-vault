import { StyleSheet, Text, View } from 'react-native';

import type { CellStatus } from '@/data/bill-status';
import { useTheme } from '@/ui/appearance';
import { CheckIcon } from '@/ui/icons';

/**
 * A bill's mark (design O5): ✓ on time, ! late, – not marked, ○ due, · before tracking, nothing
 * for later months. Each has its own shape, never colour alone.
 */
export function StatusMark({ status, size = 20 }: { status: CellStatus; size?: number }) {
  const colors = useTheme();
  const round = { width: size, height: size, borderRadius: size / 2 };
  switch (status) {
    case 'onTime':
      return (
        <View style={[styles.center, round, { backgroundColor: colors.accent }]}>
          <CheckIcon size={size * 0.6} color={colors.onAccent} />
        </View>
      );
    case 'late':
      return (
        <View style={[styles.center, round, { backgroundColor: colors.warn }]}>
          <Text style={[styles.bang, { fontSize: size * 0.65, color: colors.bg }]}>!</Text>
        </View>
      );
    case 'notMarked':
      return (
        <View style={[styles.center, { width: size, height: size }]}>
          <View style={[styles.dash, { width: size * 0.7, backgroundColor: colors.danger }]} />
        </View>
      );
    case 'due':
      return <View style={[round, styles.ring, { borderColor: colors.warn }]} />;
    case 'before':
      return (
        <View style={[styles.center, { width: size, height: size }]}>
          <View style={[styles.dot, { backgroundColor: colors.borderStrong }]} />
        </View>
      );
    case 'future':
      return <View style={{ width: size, height: size }} />;
  }
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  bang: { fontWeight: '800', includeFontPadding: false },
  dash: { height: 3, borderRadius: 2 },
  ring: { borderWidth: 2.5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});

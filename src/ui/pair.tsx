import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Two fields side by side, equal width (the design's two-column rows). */
export function Pair({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <View style={styles.row}>
      <View style={styles.cell}>{children[0]}</View>
      <View style={styles.cell}>{children[1]}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1, minWidth: 0 },
});

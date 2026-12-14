import { Text, View } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

/** The recovery key as 6 groups of 4, read out as one label by screen readers. */
export function RecoveryKeyGrid({ recoveryKey }: { recoveryKey: string }) {
  const styles = useStyles();
  const groups = recoveryKey.split('-');
  return (
    <View accessible accessibilityLabel={`Recovery key: ${groups.join(', ')}`} style={styles.grid}>
      {groups.map((g, i) => (
        <Text key={i} style={styles.group}>
          {g}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  group: {
    width: '31.5%',
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: c.chip,
    color: c.text,
    textAlign: 'center',
    fontSize: 17,
    letterSpacing: 1,
    fontFamily: fonts.mono,
  },
}));

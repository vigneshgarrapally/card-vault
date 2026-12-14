import { Pressable, Text } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { CopyIcon } from './icons';
import { fonts } from './theme';

/** The "Copy all" pill in a card or account page header. */
export function CopyAllButton({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={styles.pill}
    >
      <CopyIcon size={16} color={colors.accentText} />
      <Text style={styles.text}>Copy all</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  pill: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: c.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
}));

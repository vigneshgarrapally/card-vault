import { Pressable, Text, View } from 'react-native';

import { formatRupees } from '@/data/money';
import { plural } from '@/data/wallet';
import { goToTab } from '@/nav/tabs';
import { makeStyles, useTheme } from '@/ui/appearance';
import { ChevronIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

interface Tiles {
  banks: number;
  accounts: number;
  credit: number;
  debit: number;
  giftValue: number;
  giftCards: number;
  giftBrands: number;
}

function Tile(p: {
  value: string;
  caption: string;
  label: string;
  onPress: () => void;
  wide?: boolean;
}) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${p.label}, open the list`}
      onPress={p.onPress}
      style={[styles.tile, p.wide && styles.wide]}
    >
      <View style={styles.texts}>
        <Text style={styles.value}>{p.value}</Text>
        <Text style={styles.caption}>{p.caption}</Text>
      </View>
      <ChevronIcon color={colors.textMuted} />
    </Pressable>
  );
}

const wallet = (type?: 'credit' | 'debit' | 'account') => () => {
  goToTab('/overview', '/', type && { type });
};

/** Overview's numbers (design O1): each opens the matching list. Counts only, no spend. */
export function NumberTiles({ t }: { t: Tiles }) {
  const styles = useStyles();
  const count = (n: number, one: string, label: string, type?: 'credit' | 'debit' | 'account') => (
    <Tile value={String(n)} caption={label} label={plural(n, one)} onPress={wallet(type)} />
  );
  const giftLine = `on ${plural(t.giftCards, 'card')} · ${plural(t.giftBrands, 'brand')}`;
  return (
    <View accessibilityLabel="Your vault in numbers" style={styles.grid}>
      {count(t.banks, 'bank', 'Banks')}
      {count(t.accounts, 'account', 'Accounts', 'account')}
      {count(t.credit, 'credit card', 'Credit cards', 'credit')}
      {count(t.debit, 'debit card', 'Debit cards', 'debit')}
      <Tile
        wide
        value={formatRupees(t.giftValue)}
        caption={`Gift cards · ${giftLine}`}
        label={`Gift cards, ${formatRupees(t.giftValue)} ${giftLine.replace(' ·', ',')}`}
        onPress={() => {
          goToTab('/overview', '/gifts');
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: c.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wide: { flexBasis: '100%' },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  value: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, color: c.text },
  caption: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
}));

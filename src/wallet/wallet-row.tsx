import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import type { WalletRow } from '@/data/wallet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { BankIcon, ChevronIcon, CreditCardIcon, DebitRowIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

const ICON = { account: BankIcon, credit: CreditCardIcon, debit: DebitRowIcon };

/** One card or account: type icon in a tinted tile (shape and glyph, never colour alone). */
export function WalletRowView({ row }: { row: WalletRow }) {
  const colors = useTheme();
  const styles = useStyles();
  const Icon = ICON[row.kind];
  const tint = {
    account: colors.badgeSavings,
    credit: colors.badgeCredit,
    debit: colors.badgeDebit,
  }[row.kind];
  return (
    <Pressable
      onPress={() => {
        router.push(row.href);
      }}
      accessibilityRole="link"
      accessibilityLabel={row.label}
      style={styles.row}
    >
      <View
        style={[styles.tile, row.kind === 'account' && styles.round, { backgroundColor: tint }]}
      >
        <Icon size={24} color={colors.badgeText} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title}>
          {row.title} <Text style={styles.last4}>{`••${row.last4}`}</Text>
        </Text>
        {row.sub ? (
          <Text
            style={[
              styles.sub,
              row.tone === 'warn' && styles.warn,
              row.tone === 'bad' && styles.bad,
            ]}
          >
            {row.sub}
          </Text>
        ) : null}
      </View>
      <ChevronIcon color={colors.textMuted} />
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  tile: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 20 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: c.text },
  last4: { fontFamily: fonts.mono, fontSize: 13, color: c.textMuted },
  sub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  warn: { color: c.warn },
  bad: { color: c.danger },
}));

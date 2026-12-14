import { Image, Pressable, Text, View } from 'react-native';

import type { GiftCard } from '@/data/gift-cards';
import { brandTile, expiryLine, giftLabel, type ExpiryTone } from '@/data/gift-view';
import { formatRupees } from '@/data/money';
import { makeStyles, useTheme } from '@/ui/appearance';
import { ChevronIcon } from '@/ui/icons';
import { fonts, type Palette } from '@/ui/theme';

import { brandLogo } from './brand-logos';

export const TONE = {
  normal: 'textMuted',
  soon: 'warn',
  expired: 'danger',
} as const satisfies Record<ExpiryTone, keyof Palette>;

/** The brand's square: its logo when bundled, else three letters on a colour. */
export function GiftTile({
  brand,
  category,
  size = 40,
}: {
  brand: string;
  category: string | null;
  size?: number;
}) {
  const styles = useStyles();
  const logo = brandLogo(brand);
  if (logo) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        source={logo}
        style={[styles.tile, styles.logo, { width: size, height: size }]}
      />
    );
  }
  const t = brandTile(brand, category);
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: t.color }]}>
      <Text style={styles.tileText}>{t.code}</Text>
    </View>
  );
}

/** One gift card in the list: brand, expiry · owner, balance. */
export function GiftRow({
  gift,
  today,
  last,
  onPress,
}: {
  gift: GiftCard;
  today: Date;
  last: boolean;
  onPress: () => void;
}) {
  const colors = useTheme();
  const styles = useStyles();
  const expiry = expiryLine(gift.expiry_date, today);
  const balance = formatRupees(gift.balance_paise);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${giftLabel(gift)}, ${balance}, ${expiry.text}, ${gift.owner}`}
      onPress={onPress}
      style={[styles.row, !last && styles.divider]}
    >
      <GiftTile brand={gift.brand} category={gift.brand_category} />
      <View style={styles.texts}>
        <Text style={styles.brand}>{gift.brand}</Text>
        <Text style={styles.meta}>
          <Text style={{ color: colors[TONE[expiry.tone]] }}>{expiry.text}</Text> · {gift.owner}
        </Text>
      </View>
      <Text style={styles.balance}>{balance}</Text>
      <ChevronIcon color={colors.textMuted} />
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  tile: { borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  // Logos are drawn on white in both themes, like bank logos.
  logo: { backgroundColor: '#FFFFFF' },
  tileText: { fontFamily: fonts.bodySemi, fontSize: 10, color: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  brand: { fontFamily: fonts.bodySemi, fontSize: 15, color: c.text },
  meta: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  balance: { fontFamily: fonts.heading, fontSize: 16, color: c.text },
}));

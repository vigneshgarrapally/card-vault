import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { GiftCard } from '@/data/gift-cards';
import type { GiftGroup } from '@/data/gift-groups';
import { expiryLine } from '@/data/gift-view';
import { formatRupees } from '@/data/money';
import { plural } from '@/data/wallet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { ChevronIcon, PlusIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

import { GiftTile, TONE } from './gift-row';

/** Cards shown before "Show N more". */
const FIRST = 4;

interface Props {
  group: GiftGroup<GiftCard>;
  today: Date;
  open: boolean;
  onToggle: () => void;
  last: boolean;
}

/** A brand with 2+ gift cards: a summary row that opens to its cards and "Add another". */
export function GiftGroupRows({ group, today, open, onToggle, last }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [all, setAll] = useState(false);
  const { brand, gifts, total, next, prefill } = group;
  const counts = `${plural(gifts.length, 'card')} · ${formatRupees(total)}`;
  const shown = all ? gifts : gifts.slice(0, FIRST);
  const more = gifts.length - shown.length;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[brand, plural(gifts.length, 'card'), formatRupees(total), next?.text]
          .filter(Boolean)
          .join(', ')}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={[styles.head, (open || !last) && styles.divider]}
      >
        <GiftTile brand={brand} category={group.category} />
        <View style={styles.texts}>
          <Text style={styles.brand}>{brand}</Text>
          <Text style={styles.meta}>
            {counts}
            {next ? (
              <>
                {' · '}
                <Text style={{ color: colors[TONE[next.tone]] }}>{next.text}</Text>
              </>
            ) : null}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <ChevronIcon color={colors.textMuted} />
        </View>
      </Pressable>
      {open ? (
        <>
          {shown.map((g) => {
            const expiry = expiryLine(g.expiry_date, today);
            const last4 = g.number ? `••${g.number.slice(-4)}` : 'No number';
            const balance = formatRupees(g.balance_paise);
            return (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${brand} ${last4}, ${balance}, ${expiry.text}, ${g.owner}`}
                onPress={() => {
                  router.push(`/gift/${g.id}`);
                }}
                style={[styles.child, styles.divider]}
              >
                <View style={styles.texts}>
                  <Text style={styles.last4}>{last4}</Text>
                  <Text style={styles.meta}>
                    <Text style={{ color: colors[TONE[expiry.tone]] }}>{expiry.text}</Text> ·{' '}
                    {g.owner}
                  </Text>
                </View>
                <Text style={styles.balance}>{balance}</Text>
                <ChevronIcon color={colors.textMuted} />
              </Pressable>
            );
          })}
          {more > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Show ${String(more)} more ${brand}`}
              onPress={() => {
                setAll(true);
              }}
              style={[styles.more, styles.divider]}
            >
              <Text style={styles.moreText}>Show {more} more</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add another ${brand}`}
            onPress={() => {
              router.push({
                pathname: '/gift/edit',
                params: {
                  brand_id: prefill.brand_id,
                  person: prefill.person_id,
                  ...(prefill.value_paise ? { value: String(prefill.value_paise) } : {}),
                },
              });
            }}
            style={[styles.add, !last && styles.divider]}
          >
            <PlusIcon size={18} color={colors.accentText} />
            <Text style={styles.addText}>Add another {brand}</Text>
          </Pressable>
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((c) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  brand: { fontFamily: fonts.bodySemi, fontSize: 15, color: c.text },
  meta: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  child: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, marginLeft: 52 },
  last4: { fontFamily: fonts.mono, fontSize: 14, color: c.text },
  balance: { fontFamily: fonts.heading, fontSize: 15, color: c.text },
  more: { minHeight: 48, marginLeft: 52, justifyContent: 'center' },
  moreText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: c.text },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, marginLeft: 52 },
  addText: { fontFamily: fonts.bodySemi, fontSize: 14, color: c.accentText },
}));

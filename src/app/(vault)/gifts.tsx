import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listArchivedGiftCards, listGiftCards } from '@/data/gift-cards';
import { groupGifts } from '@/data/gift-groups';
import { giftBanner, matchesGift } from '@/data/gift-view';
import { formatRupees } from '@/data/money';
import { useVaultData } from '@/data/use-vault-data';
import { plural } from '@/data/wallet';
import type { Db } from '@/db/types';
import { GiftGroupRows } from '@/gifts/gift-group';
import { GiftRow } from '@/gifts/gift-row';
import { makeStyles, useTheme } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { ChevronIcon, LockIcon, PlusIcon, SearchIcon } from '@/ui/icons';
import { Section } from '@/ui/section';
import { fonts } from '@/ui/theme';
import { lock } from '@/vault/session';

const load = async (db: Db) => {
  const [gifts, archived] = await Promise.all([listGiftCards(db), listArchivedGiftCards(db)]);
  return { gifts, archived: archived.length };
};

// The tab bar below takes the bottom inset.
const EDGES = ['top', 'left', 'right'] as const;

const addGift = () => {
  router.push('/gift/edit');
};

export default function GiftsScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data } = useVaultData(load);
  const [query, setQuery] = useState('');
  const [openBrands, setOpenBrands] = useState<ReadonlySet<string>>(new Set());
  const today = new Date();

  const header = (
    <Header
      title="Gift cards"
      right={
        <IconButton label="Lock now" onPress={() => void lock()}>
          <LockIcon color={colors.text} />
        </IconButton>
      }
    />
  );
  if (!data)
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
      </SafeAreaView>
    );

  const shown = data.gifts.filter((g) => matchesGift(g, query));
  const groups = groupGifts(shown, today);
  const toggle = (key: string) => {
    const next = new Set(openBrands);
    if (!next.delete(key)) next.add(key);
    setOpenBrands(next);
  };
  const total = data.gifts.reduce((sum, g) => sum + g.balance_paise, 0);
  const banner = giftBanner(data.gifts, today);
  const archivedRow = data.archived ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Used up and expired: ${String(data.archived)}`}
      onPress={() => {
        router.push('/archived');
      }}
      style={styles.archived}
    >
      <Text style={styles.archivedText}>Used up and expired</Text>
      <Text style={styles.muted}>{data.archived}</Text>
      <ChevronIcon color={colors.textMuted} />
    </Pressable>
  ) : null;

  if (!data.gifts.length) {
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
        <View style={styles.center}>
          <Text style={styles.bigTitle}>No gift cards yet</Text>
          <Text style={styles.note}>
            Keep each gift card’s number, PIN and balance here, with a reminder before it expires.
          </Text>
          <Button
            label="Add a gift card"
            icon={<PlusIcon color={colors.onAccent} />}
            onPress={addGift}
          />
          {archivedRow}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      {header}
      <KeyboardForm contentContainerStyle={styles.body}>
        <View style={styles.search}>
          <SearchIcon color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search gift cards"
            placeholder="Search brand or person"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            style={styles.searchInput}
          />
        </View>
        <View style={styles.total}>
          <Text style={styles.totalN}>{formatRupees(total)}</Text>
          <Text style={styles.muted}>left on {plural(data.gifts.length, 'gift card')}</Text>
        </View>
        {banner ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${banner.title}. ${banner.sub}`}
            onPress={() => {
              router.push(`/gift/${banner.id}`);
            }}
            style={styles.banner}
          >
            <View style={styles.bannerText}>
              <Text style={styles.bannerTitle}>{banner.title}</Text>
              <Text style={styles.bannerSub}>{banner.sub}</Text>
            </View>
            <ChevronIcon color={colors.warn} />
          </Pressable>
        ) : null}
        {shown.length ? (
          <Section title="By brand · expiring first">
            {groups.map((group, i) => {
              const last = i === groups.length - 1;
              const [only] = group.gifts;
              return only && group.gifts.length === 1 ? (
                <GiftRow
                  key={group.key}
                  gift={only}
                  today={today}
                  last={last}
                  onPress={() => {
                    router.push(`/gift/${only.id}`);
                  }}
                />
              ) : (
                <GiftGroupRows
                  key={group.key}
                  group={group}
                  today={today}
                  last={last}
                  // A search shows every matching brand open.
                  open={query.trim() !== '' || openBrands.has(group.key)}
                  onToggle={() => {
                    toggle(group.key);
                  }}
                />
              );
            })}
          </Section>
        ) : (
          <Text style={styles.note}>Nothing matches “{query.trim()}”.</Text>
        )}
        {archivedRow}
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 14 },
  search: {
    height: 48,
    borderRadius: 24,
    backgroundColor: c.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, color: c.text, fontFamily: fonts.body, fontSize: 15 },
  total: {
    backgroundColor: c.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  totalN: { fontFamily: fonts.heading, fontSize: 28, color: c.text },
  muted: { fontFamily: fonts.body, fontSize: 14, color: c.textMuted },
  banner: {
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: c.warnSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerText: { flex: 1, gap: 1 },
  bannerTitle: { fontFamily: fonts.bodySemi, fontSize: 14, color: c.warn },
  bannerSub: { fontFamily: fonts.body, fontSize: 12, color: c.warnSub },
  archived: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  archivedText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: c.text },
  center: { flex: 1, justifyContent: 'center', gap: 14, padding: 24 },
  bigTitle: { fontFamily: fonts.heading, fontSize: 22, color: c.text, textAlign: 'center' },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: c.textMuted,
    textAlign: 'center',
  },
}));

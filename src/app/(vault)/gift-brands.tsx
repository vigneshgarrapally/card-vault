import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { categoryOf } from '@/data/gift-brand-catalog';
import { brandsSummary, listGiftBrands, type GiftBrand } from '@/data/gift-brands';
import { useVaultData } from '@/data/use-vault-data';
import { plural } from '@/data/wallet';
import { BrandSheet } from '@/forms/brand-sheet';
import { GiftTile } from '@/gifts/gift-row';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Header } from '@/ui/header';
import { ChevronIcon } from '@/ui/icons';
import { Section } from '@/ui/section';
import { fonts } from '@/ui/theme';

/** Profile → Gift card brands (design 9q): built-in brands in use, then every custom brand. */
export default function GiftBrandsScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, reload } = useVaultData(listGiftBrands);
  const [editing, setEditing] = useState<GiftBrand | null>(null);
  const inUse = data?.filter((b) => b.builtin && b.total) ?? [];
  const custom = data?.filter((b) => !b.builtin) ?? [];

  const row = (b: GiftBrand, i: number, list: GiftBrand[]) => {
    const tag = b.builtin ? 'Built-in' : 'Custom';
    const use = b.total ? plural(b.total, 'card') : 'no gift cards';
    const summary = b.builtin ? use : `${categoryOf(b.category).label} · ${use}`;
    const body = (
      <>
        <GiftTile brand={b.name} category={b.category} size={44} />
        <View style={styles.texts}>
          <View style={styles.nameLine}>
            <Text style={styles.name}>{b.name}</Text>
            <Text style={styles.tag}>{tag}</Text>
          </View>
          <Text style={styles.summary}>{summary}</Text>
        </View>
      </>
    );
    const style = [styles.row, i < list.length - 1 && styles.divider];
    if (b.builtin) {
      return (
        <View
          key={b.id}
          accessible
          accessibilityLabel={`${b.name}, ${tag}, ${summary}`}
          style={style}
        >
          {body}
        </View>
      );
    }
    return (
      <Pressable
        key={b.id}
        accessibilityRole="button"
        accessibilityLabel={`${b.name}, ${tag}, ${summary}. Rename or delete`}
        onPress={() => {
          setEditing(b);
        }}
        style={style}
      >
        {body}
        <ChevronIcon color={colors.textMuted} />
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Gift card brands" subtitle={data ? brandsSummary(data) : ''} leave="back" />
      <ScrollView contentContainerStyle={styles.body}>
        {inUse.length ? (
          <View style={styles.group}>
            <Section title="In use">{inUse.map(row)}</Section>
            <Text style={styles.help}>
              Built-in brands keep their name (it is how Tijori matches them in the list). They
              can’t be renamed or deleted.
            </Text>
          </View>
        ) : null}
        {custom.length ? (
          <View style={styles.group}>
            <Section title="Custom">{custom.map(row)}</Section>
            <Text style={styles.help}>
              A custom brand can be renamed, or deleted when no gift card uses it, archived ones
              included.
            </Text>
          </View>
        ) : null}
        <Text style={styles.help}>
          Add a brand from the gift card form: Brand → Add a custom brand.
        </Text>
      </ScrollView>
      {editing ? (
        <BrandSheet
          brand={editing}
          onClose={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  group: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  tag: { fontFamily: fonts.bodyMedium, fontSize: 11, color: c.textMuted },
  summary: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  help: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: c.textMuted,
  },
}));

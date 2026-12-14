import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeleteBankSheet } from '@/banks/delete-bank-sheet';
import { bankLine, listBankItems } from '@/data/bank-items';
import { listBanks } from '@/data/banks';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { BankSheet } from '@/forms/bank-sheet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { BankTile } from '@/ui/bank-tile';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { PencilIcon, PhoneIcon } from '@/ui/icons';
import { InfoRow, Section } from '@/ui/section';
import { fonts } from '@/ui/theme';

/** Bank settings: helpline, what's in it, Delete bank (custom banks only). */
export default function BankScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, reload } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [banks, items] = await Promise.all([listBanks(db), listBankItems(db, id)]);
        return { bank: banks.find((b) => b.id === id), items };
      },
      [id],
    ),
  );
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null);

  if (!data) return <SafeAreaView style={styles.screen} />;
  const { bank, items } = data;
  if (!bank) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title="Bank" leave="back" />
        <Text style={styles.missing}>This bank is no longer in the vault.</Text>
      </SafeAreaView>
    );
  }

  const pill = (label: string, icon: ReactNode, onPress: () => void, text: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={styles.pill}
    >
      {icon}
      <Text style={styles.pillText}>{text}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={bank.name}
        subtitle="Bank settings"
        leave="back"
        right={
          <IconButton
            label="Edit bank"
            onPress={() => {
              setSheet('edit');
            }}
          >
            <PencilIcon size={20} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.top}>
          <BankTile name={bank.name} short_code={bank.short_code} color={bank.color} size={56} />
          <View style={styles.texts}>
            <Text style={styles.name}>{bank.name}</Text>
            <Text style={styles.line}>{bankLine(items)}</Text>
          </View>
        </View>

        <View style={styles.group}>
          <Section title="Details">
            <InfoRow
              last
              mono
              label="Helpline"
              value={bank.helpline ?? 'Not saved'}
              right={
                bank.helpline
                  ? pill(
                      `Call ${bank.name} helpline`,
                      <PhoneIcon size={16} color={colors.accentText} />,
                      () => void Linking.openURL(`tel:${bank.helpline ?? ''}`),
                      'Call',
                    )
                  : null
              }
            />
          </Section>
        </View>

        {items.length ? (
          <Section title="In this bank">
            {items.map((it, i) => (
              <View key={it.id} style={[styles.item, i < items.length - 1 && styles.divider]}>
                <Text style={styles.itemTitle}>{it.title}</Text>
                <Text style={styles.itemMeta}>
                  {it.archived ? `${it.meta} · archived` : it.meta}
                </Text>
              </View>
            ))}
          </Section>
        ) : null}

        {bank.builtin ? null : (
          <View style={styles.group}>
            <Button
              variant="dangerOutline"
              label="Delete bank"
              onPress={() => {
                setSheet('delete');
              }}
            />
            <Text style={styles.help}>
              Only when nothing active uses it. Archived items are deleted with it.
            </Text>
          </View>
        )}
      </ScrollView>

      {sheet === 'edit' ? (
        <BankSheet
          bankId={id}
          onClose={() => {
            setSheet(null);
            reload();
          }}
        />
      ) : null}
      {sheet === 'delete' ? (
        <DeleteBankSheet
          bank={bank}
          items={items}
          onClose={() => {
            setSheet(null);
          }}
          onDeleted={() => {
            setSheet(null);
            if (router.canGoBack()) router.back();
            else router.replace('/banks');
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  missing: { fontFamily: fonts.body, fontSize: 15, color: c.textMuted, padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 4 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bodySemi, fontSize: 17, color: c.text },
  line: { fontFamily: fonts.body, fontSize: 13, color: c.textMuted },
  group: { gap: 8 },
  help: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
  pill: {
    height: 40,
    minWidth: 44,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: c.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
  item: { minHeight: 56, justifyContent: 'center', gap: 2, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  itemTitle: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  itemMeta: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
}));

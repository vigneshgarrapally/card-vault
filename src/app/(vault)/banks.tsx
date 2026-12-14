import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listBankSummaries, type BankSummary } from '@/data/bank-items';
import { useVaultData } from '@/data/use-vault-data';
import { plural } from '@/data/wallet';
import { BankSheet } from '@/forms/bank-sheet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { BankTile } from '@/ui/bank-tile';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { ChevronIcon, PlusIcon } from '@/ui/icons';
import { Section } from '@/ui/section';
import { fonts } from '@/ui/theme';

/** Every bank, including the ones the wallet doesn't show (nothing active in them). */
export default function BanksScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, reload } = useVaultData(listBankSummaries);
  const [adding, setAdding] = useState(false);
  const inUse = data?.filter((b) => b.inUse) ?? [];
  const idle = data?.filter((b) => !b.inUse) ?? [];

  const rows = (list: BankSummary[]) =>
    list.map(({ bank, summary }, i) => (
      <Pressable
        key={bank.id}
        accessibilityRole="button"
        accessibilityLabel={`${bank.name}, ${summary}`}
        onPress={() => {
          router.push(`/bank/${bank.id}`);
        }}
        style={[styles.row, i < list.length - 1 && styles.divider]}
      >
        <BankTile name={bank.name} short_code={bank.short_code} color={bank.color} size={44} />
        <View style={styles.texts}>
          <Text style={styles.name}>{bank.name}</Text>
          <Text style={styles.summary}>{summary}</Text>
        </View>
        <ChevronIcon color={colors.textMuted} />
      </Pressable>
    ));

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title="Banks"
        subtitle={data ? `${plural(data.length, 'bank')} · every one, even with nothing in it` : ''}
        leave="back"
      />
      <ScrollView contentContainerStyle={styles.body}>
        {inUse.length ? <Section title="In use">{rows(inUse)}</Section> : null}
        {idle.length ? (
          <View style={styles.group}>
            <Section title="Not in the wallet">{rows(idle)}</Section>
            <Text style={styles.help}>
              The wallet shows only banks with something active. Their settings and Delete live
              here.
            </Text>
          </View>
        ) : null}
        <Button
          variant="outline"
          label="Add a bank"
          icon={<PlusIcon size={18} color={colors.text} />}
          onPress={() => {
            setAdding(true);
          }}
        />
      </ScrollView>
      {adding ? (
        <BankSheet
          bankId={null}
          onClose={() => {
            setAdding(false);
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
  name: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  summary: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  help: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: c.textMuted,
  },
}));

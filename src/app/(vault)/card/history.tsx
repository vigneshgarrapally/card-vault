import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listBanks } from '@/data/banks';
import { listBillPayments } from '@/data/bill-payments';
import { paymentHistory, trackingSince, type HistoryCell } from '@/data/bill-status';
import { getCard } from '@/data/cards';
import { cellDetail, historySummary } from '@/data/history-text';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { HistoryGrid } from '@/history/history-grid';
import { StatusMark } from '@/history/status-mark';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Header } from '@/ui/header';
import { CheckIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

const LEGEND = [
  ['onTime', 'On time'],
  ['late', 'Late'],
  ['notMarked', 'Not marked'],
  ['due', 'Due'],
  ['before', 'Not tracked'],
] as const;

/** Card → Bill → Payment history (design O5, O6): the last 12 months of one card's bills. */
export default function PaymentHistoryScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [card, payments, banks, people] = await Promise.all([
          getCard(db, id),
          listBillPayments(db, id),
          listBanks(db),
          listPeople(db),
        ]);
        return { card, payments, banks, people };
      },
      [id],
    ),
  );
  const [selected, setSelected] = useState<HistoryCell | null>(null);

  if (!data) return <SafeAreaView style={styles.screen} />;
  const { card, payments } = data;
  const dueDay = card?.due_day ?? null;
  if (!card || dueDay === null) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title="Payment history" leave="back" />
        <Text style={styles.foot}>This card has no bills to show.</Text>
      </SafeAreaView>
    );
  }
  const since = trackingSince(card.created_at, payments[0]?.due_date);
  const history = paymentHistory(dueDay, payments, since, new Date());
  const summary = historySummary(history, since);
  const detail = selected && cellDetail(selected);
  const bank = data.banks.find((b) => b.id === card.bank_id)?.name ?? '';
  const owner = data.people.find((p) => p.id === card.person_id)?.name ?? '';
  const tone = selected?.status === 'late' || selected?.status === 'due' ? colors.warn : null;
  const edge =
    tone ??
    (selected?.status === 'notMarked'
      ? colors.danger
      : selected?.status === 'onTime'
        ? colors.accent
        : colors.border);

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title="Payment history"
        subtitle={`${card.name} ••${card.last4} · ${bank} · ${owner}`}
        leave="back"
      />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          {summary.clean ? (
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
              <CheckIcon size={20} color={colors.accentText} />
            </View>
          ) : (
            <StatusMark status="late" size={40} />
          )}
          <View style={styles.cardText}>
            <Text style={styles.summaryTitle}>{summary.title}</Text>
            <Text style={styles.muted}>{summary.sub}</Text>
          </View>
        </View>
        <HistoryGrid years={history.years} selected={selected} onSelect={setSelected} />
        {selected && detail ? (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.card, styles.detail, { borderLeftColor: edge }]}
          >
            <StatusMark status={selected.status} size={24} />
            <View style={styles.cardText}>
              <Text style={styles.detailTitle}>{detail.title}</Text>
              <Text style={styles.muted}>{detail.sub}</Text>
            </View>
          </View>
        ) : null}
        <View accessibilityLabel="Legend" style={styles.legend}>
          {LEGEND.map(([status, label]) => (
            <View key={status} style={styles.legendItem}>
              <StatusMark status={status} size={16} />
              <Text style={styles.legendText}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.foot}>Only what you marked in Tijori. Not your credit report.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 14 },
  card: {
    backgroundColor: c.surface,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  detail: { paddingVertical: 14, gap: 12, borderLeftWidth: 4 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1, minWidth: 0, gap: 3 },
  summaryTitle: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 23, color: c.text },
  detailTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: c.text },
  muted: { fontFamily: fonts.body, fontSize: 13, color: c.textMuted },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 16,
    paddingHorizontal: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  foot: {
    marginHorizontal: 4,
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: c.textMuted,
  },
}));

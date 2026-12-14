import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listAccounts } from '@/data/accounts';
import { listBillPayments, setBillPaid } from '@/data/bill-payments';
import { listCards } from '@/data/cards';
import { formatDayMonth, fromIsoDate } from '@/data/dates';
import { listGiftCards } from '@/data/gift-cards';
import { formatRupees } from '@/data/money';
import { buildOverview, type OverviewRow } from '@/data/overview';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import { plural } from '@/data/wallet';
import type { Db } from '@/db/types';
import { useTimed } from '@/lib/use-timed';
import { Group } from '@/overview/group';
import { NumberTiles } from '@/overview/number-tiles';
import { RowList } from '@/overview/overview-row';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { CheckIcon, LockIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { fonts } from '@/ui/theme';
import { lock } from '@/vault/session';

const load = async (db: Db) => {
  const [people, accounts, cards, gifts, payments] = await Promise.all([
    listPeople(db),
    listAccounts(db),
    listCards(db),
    listGiftCards(db),
    listBillPayments(db),
  ]);
  return { people, accounts, cards, gifts, payments };
};

// The tab bar below takes the bottom inset.
const EDGES = ['top', 'left', 'right'] as const;
const NOTICE_MS = 6_000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Marked {
  cardId: string;
  due: string;
  text: string;
}

/** The fourth tab (design O1–O3): numbers, this month's bills, what's expiring. */
export default function OverviewScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, db, reload } = useVaultData(load);
  const [marked, setMarked] = useTimed<Marked>(NOTICE_MS);
  const today = new Date();

  const header = (
    <Header
      title="Overview"
      subtitle={`${DAYS[today.getDay()] ?? ''}, ${formatDayMonth(today)}`}
      right={
        <IconButton label="Lock now" onPress={() => void lock()}>
          <LockIcon color={colors.text} />
        </IconButton>
      }
    />
  );
  if (!data) {
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
      </SafeAreaView>
    );
  }

  const o = buildOverview({ ...data, today });
  const b = o.bills;

  async function mark(r: OverviewRow) {
    if (!db || !r.mark) return;
    await setBillPaid(db, r.mark.cardId, r.mark.due, true);
    const due = formatDayMonth(fromIsoDate(r.mark.due));
    setMarked({ ...r.mark, text: `${r.title} ••${r.last4 ?? ''} marked paid for ${due}` });
    reload();
  }
  async function undo() {
    if (!db || !marked) return;
    await setBillPaid(db, marked.cardId, marked.due, false);
    setMarked(null);
    reload();
  }

  const billGroups: [OverviewRow[], string, 'bad' | 'warn' | 'muted'][] = [
    [b.overdue, 'Overdue', 'bad'],
    [b.dueSoon, 'Due soon', 'warn'],
    [b.upcoming, 'Upcoming', 'muted'],
  ];
  const allPaid = b.total > 0 && b.paidCount === b.total;

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={styles.body}>
        <NumberTiles t={o.tiles} />
        {b.total > 0 ? (
          <View style={styles.billsHead}>
            <Text accessibilityRole="header" style={styles.h2}>
              {`${b.month} bills · ${String(b.paidCount)} of ${String(b.total)} paid`}
            </Text>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${b.month} bills paid`}
              accessibilityValue={{ min: 0, max: b.total, now: b.paidCount }}
              style={styles.track}
            >
              <View style={[styles.fill, { width: `${String((b.paidCount / b.total) * 100)}%` }]} />
            </View>
          </View>
        ) : null}
        {marked ? (
          <Notice
            text={marked.text}
            action={<Button variant="text" label="Undo" onPress={() => void undo()} />}
          />
        ) : null}
        {allPaid ? (
          <View accessibilityRole="summary" style={styles.allPaid}>
            <View style={styles.allPaidIcon}>
              <CheckIcon size={22} color={colors.accentText} />
            </View>
            <View style={styles.allPaidText}>
              <Text style={styles.allPaidTitle}>All paid for {b.month}</Text>
              {b.nextDue ? <Text style={styles.muted}>Next due: {b.nextDue}</Text> : null}
            </View>
          </View>
        ) : null}
        {billGroups.map(([rows, title, tone]) =>
          rows.length ? (
            <Group key={title} title={`${title} · ${String(rows.length)}`} tone={tone}>
              <RowList rows={rows} onMark={(r) => void mark(r)} />
            </Group>
          ) : null,
        )}
        {b.paid.length ? (
          <Group title={`Paid · ${String(b.paid.length)}`} fold={allPaid ? 'folded' : 'open'}>
            <RowList rows={b.paid} />
          </Group>
        ) : null}
        {b.notTracked.length ? (
          <Group title={`Not tracked · ${String(b.notTracked.length)}`} fold="folded">
            <RowList rows={b.notTracked} />
          </Group>
        ) : null}
        {o.expiring.length ? (
          <Group title={`Expiring in 30 days · ${String(o.expiring.length)}`} tone="warn">
            <RowList rows={o.expiring} />
          </Group>
        ) : null}
        {o.expired.rows.length ? (
          <Group
            title={`Expired with balance · ${String(o.expired.rows.length)}`}
            tone="bad"
            note={`${plural(o.expired.rows.length, 'card')} · ${formatRupees(o.expired.total)} left to redeem or get extended`}
          >
            <RowList rows={o.expired.rows} />
          </Group>
        ) : null}
        <Text style={styles.foot}>
          {o.expiring.length || o.expired.rows.length
            ? 'Cards and gift cards expiring within 30 days. Expired gift cards stay here while they still hold a balance.'
            : 'Nothing expiring in the next 30 days.'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 16 },
  billsHead: { gap: 8, marginTop: 6 },
  h2: { marginHorizontal: 4, fontFamily: fonts.heading, fontSize: 18, color: c.text },
  track: {
    height: 4,
    marginHorizontal: 4,
    borderRadius: 2,
    backgroundColor: c.border,
    overflow: 'hidden',
  },
  fill: { height: 4, borderRadius: 2, backgroundColor: c.accent },
  allPaid: {
    backgroundColor: c.surface,
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  allPaidIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allPaidText: { flex: 1, gap: 3 },
  allPaidTitle: { fontFamily: fonts.heading, fontSize: 18, color: c.text },
  muted: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: c.textMuted },
  foot: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: c.textMuted,
  },
}));

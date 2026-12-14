import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCOUNT_TYPE_LABEL, listAccounts } from '@/data/accounts';
import { listBanks } from '@/data/banks';
import { isBillPaid } from '@/data/bill';
import { setBillPaid } from '@/data/bill-payments';
import { overdueDues } from '@/data/bill-status';
import { archiveCard, getCard, getCardCvv, getCardNotes, listAddons } from '@/data/cards';
import { cardCopyText } from '@/data/copy-all';
import {
  daysBetween,
  formatDayMonth,
  isoDate,
  monthName,
  nextDueDate,
  ordinal,
} from '@/data/dates';
import { formatRupees } from '@/data/money';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import { InUseError } from '@/data/store';
import { formatExpiry, isExpired, NETWORK_LABEL } from '@/data/validation';
import type { Db } from '@/db/types';
import { copyAndClearLater } from '@/lib/clipboard';
import { confirm } from '@/lib/confirm';
import { useTimed } from '@/lib/use-timed';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { CopyAllButton } from '@/ui/copy-all-button';
import { Header } from '@/ui/header';
import { NavRow } from '@/ui/nav-row';
import { HiddenNotes } from '@/ui/hidden-notes';
import { CopyIcon, FingerprintIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { InfoRow, Section } from '@/ui/section';
import { fonts } from '@/ui/theme';
import { TileButton } from '@/ui/tile-button';
import { BillDueRow } from '@/wallet/bill-due-row';
import { CardFace } from '@/wallet/card-face';
import { freshCheck } from '@/vault/fresh-check';
import { useCheckName } from '@/vault/use-check-name';

const REVEAL_MS = 25_000;
const NOTICE_MS = 4_000;

export default function CardScreen() {
  const check = useCheckName();
  const colors = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, db, reload } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [card, banks, people, accounts, addons] = await Promise.all([
          getCard(db, id),
          listBanks(db),
          listPeople(db),
          listAccounts(db),
          listAddons(db, id),
        ]);
        const primary = card?.primary_card_id ? await getCard(db, card.primary_card_id) : null;
        return { card, banks, people, accounts, addons, primary };
      },
      [id],
    ),
  );
  const [shown, setShown] = useTimed<{ cvv: string | null }>(REVEAL_MS);
  const [notice, setNotice] = useTimed<string>(NOTICE_MS);
  // Notes stay shown until the screen closes (or the app locks), as on an account.
  const [notes, setNotes] = useState<string | null>(null);

  if (!data) return <SafeAreaView style={styles.screen} />;
  const { card } = data;
  if (!card) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title="Card" leave="back" />
        <Text style={styles.missing}>This card is no longer in the vault.</Text>
      </SafeAreaView>
    );
  }
  const bank = data.banks.find((b) => b.id === card.bank_id);
  const owner = data.people.find((p) => p.id === card.person_id)?.name ?? '';
  const linked = data.accounts.find((a) => a.id === card.linked_account_id);
  const kind = card.kind === 'credit' ? 'Credit' : 'Debit';
  const today = new Date();
  const { primary } = data;
  // An add-on uses its primary card's bill, limit and reminder.
  const bill = primary ?? card;
  const tracked = bill.kind === 'credit' && bill.track_bill_paid === 1;
  // The oldest bill still not marked comes first, so a reminder's tap lands on it.
  const overdue =
    tracked && bill.due_day !== null
      ? overdueDues({ ...bill, due_day: bill.due_day }, today)[0]
      : undefined;
  const due = bill.due_day === null ? null : (overdue ?? nextDueDate(bill.due_day, today));
  const expired = isExpired(card.expiry_month, card.expiry_year, today);
  const personName = (pid: string) => data.people.find((p) => p.id === pid)?.name ?? '';
  const dueDays = due ? daysBetween(today, due) : null;
  // Tracked credit cards with a bill, add-ons included (they show their primary's).
  const hasHistory = tracked && bill.due_day !== null;

  async function copy(what: string, value: string) {
    await copyAndClearLater(value);
    setNotice(`${what} copied · clears in 45 s`);
  }

  async function revealNotes() {
    if (!db || !(await freshCheck())) return;
    setNotes((await getCardNotes(db, id)) ?? '');
  }

  async function copyAll() {
    if (!db) return;
    let cvv: string | null = null;
    if (card?.has_cvv) {
      // The CVV is secret: a fresh check every time, and nothing is copied without it.
      if (!(await freshCheck())) return;
      cvv = await getCardCvv(db, id);
    }
    if (!card) return;
    await copy('Card details', cardCopyText({ ...card, bank: bank?.name ?? '', cvv }));
  }

  async function showCvv() {
    if (!db || !(await freshCheck())) return;
    const cvv = await getCardCvv(db, id);
    if (!cvv) return;
    setShown({ cvv });
    await copy('CVV', cvv);
  }

  async function toggleBillPaid(dueDate: Date, paid: boolean) {
    if (!db) return;
    // Undo removes that due date's mark only.
    await setBillPaid(db, id, isoDate(dueDate), !paid);
    reload();
  }

  async function archive() {
    if (!db) return;
    const ok = await confirm(
      'Archive this card?',
      'It leaves the wallet and stops its reminders. Its details stay in the vault and in backups.',
      'Archive',
    );
    if (!ok) return;
    try {
      await archiveCard(db, id);
      router.back();
    } catch (e) {
      if (!(e instanceof InUseError)) throw e;
      Alert.alert('Can’t archive yet', e.message);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={card.name}
        subtitle={`${bank?.name ?? ''} · ${kind} · ${owner}`}
        leave="back"
        right={
          <CopyAllButton
            label={
              card.has_cvv ? 'Copy all card details, including the CVV' : 'Copy all card details'
            }
            onPress={() => void copyAll()}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        {expired ? (
          <Notice
            tone="bad"
            text={`This card expired in ${monthName(card.expiry_month)} ${String(card.expiry_year)}. Add the new expiry, or archive it.`}
          />
        ) : null}
        <CardFace
          card={card}
          bankCode={bank?.short_code ?? ''}
          color={bank?.color ?? colors.surface}
          numberShown={shown !== null}
          cvv={shown?.cvv ?? null}
          onPress={() => {
            setShown({ cvv: null }); // the CVV needs its own fresh check every time
          }}
        />
        {shown ? (
          <Notice
            text="Number shown · hides again in 25 s"
            action={
              <Button
                variant="text"
                label="Hide now"
                onPress={() => {
                  setShown(null);
                }}
              />
            }
          />
        ) : null}
        <View style={styles.tiles}>
          <TileButton
            label="Number"
            accessibilityLabel="Copy card number"
            icon={<CopyIcon color={colors.text} />}
            onPress={() => void copy('Number', card.number)}
          />
          <TileButton
            label="Expiry"
            accessibilityLabel="Copy expiry"
            icon={<CopyIcon color={colors.text} />}
            onPress={() => void copy('Expiry', formatExpiry(card.expiry_month, card.expiry_year))}
          />
          {card.name_on_card ? (
            <TileButton
              label="Name"
              accessibilityLabel="Copy name on card"
              icon={<CopyIcon color={colors.text} />}
              onPress={() => void copy('Name', card.name_on_card ?? '')}
            />
          ) : null}
          {card.has_cvv ? (
            <TileButton
              guarded
              label="CVV"
              accessibilityLabel={`Show and copy CVV, asks for ${check}`}
              icon={<FingerprintIcon size={18} color={colors.accentText} />}
              onPress={() => void showCvv()}
            />
          ) : null}
        </View>
        {notice ? (
          <Notice text={notice} />
        ) : (
          <Text style={styles.help}>
            Copied details clear after 45 s.
            {card.has_cvv ? ` The CVV always asks for your ${check}.` : ''}
          </Text>
        )}
        {card.is_addon && !primary ? (
          <Section title="Bill">
            <InfoRow
              last
              label="Add-on · primary not in the vault"
              value="No due date, limit or reminders"
            />
          </Section>
        ) : card.kind === 'credit' ? (
          <Section title={primary ? `Bill · from ${primary.name} ••${primary.last4}` : 'Bill'}>
            {tracked && due && dueDays !== null ? (
              <BillDueRow
                due={due}
                days={dueDays}
                paid={isBillPaid(bill, due)}
                nextStatement={
                  bill.statement_day === null ? null : nextDueDate(bill.statement_day, today)
                }
                onToggle={
                  primary ? undefined : () => void toggleBillPaid(due, isBillPaid(bill, due))
                }
              />
            ) : (
              <InfoRow
                label="Next payment due"
                value={due ? formatDayMonth(due) : 'Not set'}
                right={
                  dueDays !== null && dueDays <= 7 ? (
                    <Text style={styles.dueBadge}>
                      {dueDays === 0
                        ? 'Today'
                        : dueDays === 1
                          ? 'Tomorrow'
                          : `In ${String(dueDays)} days`}
                    </Text>
                  ) : null
                }
              />
            )}
            <InfoRow
              label="Statement day"
              value={
                bill.statement_day === null
                  ? 'Not set'
                  : `${ordinal(bill.statement_day)} of each month`
              }
            />
            <InfoRow
              label="Reminder"
              value={
                bill.remind_days_before === null
                  ? 'Off'
                  : tracked
                    ? `Daily from ${String(bill.remind_days_before)} days before the due date, until marked paid`
                    : 'Off · bills not tracked' // tracking off: no bill reminders (12 Dec)
              }
            />
            <InfoRow
              last={!hasHistory}
              label="Credit limit"
              value={
                bill.credit_limit_paise === null ? 'Not set' : formatRupees(bill.credit_limit_paise)
              }
            />
            {hasHistory ? (
              <NavRow
                last
                inline
                label="Payment history"
                summary="Last 12 months"
                onPress={() => {
                  router.push({ pathname: '/card/history', params: { id: bill.id } });
                }}
              />
            ) : null}
          </Section>
        ) : null}
        {data.addons.length ? (
          <Section title="Add-on cards">
            {data.addons.map((a, i) => (
              <InfoRow
                key={a.id}
                last={i === data.addons.length - 1}
                label={`${a.name} ••${a.last4}`}
                value={personName(a.person_id)}
                onPress={() => {
                  router.push(`/card/${a.id}`);
                }}
              />
            ))}
          </Section>
        ) : null}
        <Section title="Details">
          <InfoRow label="Card type" value={card.is_addon ? 'Credit · add-on' : kind} />
          {primary ? (
            <InfoRow
              label="Add-on of"
              value={`${primary.name} ••${primary.last4} · ${personName(primary.person_id)}`}
              onPress={() => {
                router.push(`/card/${primary.id}`);
              }}
            />
          ) : null}
          <InfoRow label="Belongs to" value={owner} />
          {card.nickname ? <InfoRow label="Nickname" value={card.nickname} /> : null}
          {linked ? (
            <InfoRow
              label="Linked account"
              value={`${ACCOUNT_TYPE_LABEL[linked.type]} ••${linked.last4}`}
              onPress={() => {
                router.push(`/account/${linked.id}`);
              }}
            />
          ) : null}
          <InfoRow
            last
            label="Network"
            value={[NETWORK_LABEL[card.network], card.variant].filter(Boolean).join(' · ')}
          />
        </Section>
        {card.has_notes ? <HiddenNotes notes={notes} onReveal={() => void revealNotes()} /> : null}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.footerButton}>
          <Button variant="outline" label="Archive" onPress={() => void archive()} />
        </View>
        <View style={styles.footerButton}>
          <Button
            label="Edit"
            onPress={() => {
              router.push({ pathname: '/card/edit', params: { id } });
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  missing: { fontFamily: fonts.body, fontSize: 15, color: c.textMuted, padding: 24 },
  tiles: { flexDirection: 'row', gap: 8 },
  help: {
    marginTop: -8,
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
  dueBadge: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: c.warnSoft,
    color: c.warn,
  },
  notes: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: c.text,
    paddingVertical: 14,
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  footerButton: { flex: 1 },
}));

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { daysBetween, formatDate, fromIsoDate } from '@/data/dates';
import { getGiftCard, getGiftPin, markGiftUsedUp, setGiftBalance } from '@/data/gift-cards';
import { brandTile, SOON_DAYS } from '@/data/gift-view';
import { formatRupees } from '@/data/money';
import { useVaultData } from '@/data/use-vault-data';
import { formatCardNumber } from '@/data/validation';
import type { Db } from '@/db/types';
import { BalanceSheet } from '@/gifts/balance-sheet';
import { copyAndClearLater } from '@/lib/clipboard';
import { confirm } from '@/lib/confirm';
import { useTimed } from '@/lib/use-timed';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { CopyIcon, FingerprintIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { InfoRow, Section } from '@/ui/section';
import { fonts } from '@/ui/theme';
import { freshCheck } from '@/vault/fresh-check';
import { useCheckName } from '@/vault/use-check-name';

const REVEAL_MS = 25_000;
const NOTICE_MS = 4_000;

function expiresText(iso: string | null, today: Date) {
  if (!iso) return { text: 'No expiry', soon: false };
  const d = fromIsoDate(iso);
  const days = daysBetween(today, d);
  if (days < 0) return { text: `${formatDate(d)} · expired`, soon: true };
  const left =
    days === 0 ? 'expires today' : days === 1 ? '1 day left' : `${String(days)} days left`;
  return { text: `${formatDate(d)} · ${left}`, soon: days <= SOON_DAYS };
}

export default function GiftScreen() {
  const check = useCheckName();
  const colors = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, db, reload } = useVaultData(
    useCallback(async (db: Db) => ({ gift: await getGiftCard(db, id) }), [id]),
  );
  const [pin, setPin] = useTimed<string>(REVEAL_MS);
  const [notice, setNotice] = useTimed<string>(NOTICE_MS);
  const [updating, setUpdating] = useState(false);

  if (!data) return <SafeAreaView style={styles.screen} />;
  const { gift } = data;
  if (!gift) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title="Gift card" leave="back" />
        <Text style={styles.missing}>This gift card is no longer in the vault.</Text>
      </SafeAreaView>
    );
  }
  const expires = expiresText(gift.expiry_date, new Date());

  async function copy(what: string, value: string) {
    await copyAndClearLater(value);
    setNotice(`${what} copied · clears in 45 s`);
  }

  // The PIN needs a fresh check every time; it shows for 25 s and is copied.
  async function showPin() {
    if (!db || !(await freshCheck())) return;
    const p = await getGiftPin(db, id);
    if (!p) return;
    setPin(p);
    await copy('PIN', p);
  }

  async function usedUp() {
    if (!db) return;
    const ok = await confirm(
      'Mark this gift card used up?',
      'It moves to Archived and stops its reminders. You can restore it from there.',
      'Mark used up',
    );
    if (!ok) return;
    await markGiftUsedUp(db, id);
    router.back();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header title={gift.brand} subtitle={`Gift card · ${gift.owner}`} leave="back" />
      <ScrollView contentContainerStyle={styles.body}>
        <View
          style={[
            styles.hero,
            { backgroundColor: brandTile(gift.brand, gift.brand_category).color },
          ]}
        >
          <View style={styles.heroText}>
            <Text style={styles.balance}>{formatRupees(gift.balance_paise)}</Text>
            <Text style={styles.of}>
              {gift.value_paise === null ? 'left' : `left of ${formatRupees(gift.value_paise)}`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Update balance"
            onPress={() => {
              setUpdating(true);
            }}
            style={styles.update}
          >
            <Text style={styles.updateText}>Update balance</Text>
          </Pressable>
        </View>
        {gift.number || gift.has_pin ? (
          <Section title="Card">
            {gift.number ? (
              <InfoRow
                last={!gift.has_pin}
                label="Card number"
                value={formatCardNumber(gift.number)}
                mono
                right={
                  <IconButton
                    filled
                    label="Copy card number"
                    onPress={() => void copy('Number', gift.number ?? '')}
                  >
                    <CopyIcon color={colors.text} />
                  </IconButton>
                }
              />
            ) : null}
            {gift.has_pin ? (
              <InfoRow
                last
                label="PIN"
                value={pin ?? '••••••'}
                mono
                right={
                  pin ? null : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Show PIN, asks for ${check}`}
                      onPress={() => void showPin()}
                      style={styles.show}
                    >
                      <FingerprintIcon size={16} color={colors.accentText} />
                      <Text style={styles.showText}>Show</Text>
                    </Pressable>
                  )
                }
              />
            ) : null}
          </Section>
        ) : null}
        {notice ? <Notice text={notice} /> : null}
        <Section title="Details">
          <InfoRow
            label="Expires"
            value={expires.text}
            valueColor={expires.soon ? colors.warn : undefined}
          />
          <InfoRow label="Belongs to" value={gift.owner} />
          <InfoRow last label="Added" value={formatDate(new Date(gift.created_at))} />
        </Section>
        {gift.notes ? (
          <Section title="Notes">
            <Text style={styles.notes}>{gift.notes}</Text>
          </Section>
        ) : null}
        <Text style={styles.help}>
          Copied number and PIN clear after 45 seconds.
          {gift.expiry_date ? ' You get a reminder 30 days and 7 days before it expires.' : ''}
        </Text>
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.footerButton}>
          <Button variant="outline" label="Mark used up" onPress={() => void usedUp()} />
        </View>
        <View style={styles.footerButton}>
          <Button
            label="Edit"
            onPress={() => {
              router.push({ pathname: '/gift/edit', params: { id } });
            }}
          />
        </View>
      </View>
      {updating && db ? (
        <BalanceSheet
          balance={gift.balance_paise}
          onSave={async (paise) => {
            await setGiftBalance(db, id, paise);
            reload();
          }}
          onClose={() => {
            setUpdating(false);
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
  hero: { borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroText: { flex: 1, gap: 2 },
  balance: { fontFamily: fonts.heading, fontSize: 32, color: '#FFFFFF' },
  of: { fontFamily: fonts.body, fontSize: 14, color: '#FFFFFF', opacity: 0.85 },
  update: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
  },
  updateText: { fontFamily: fonts.bodySemi, fontSize: 13, color: '#FFFFFF' },
  show: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: c.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  showText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
  notes: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: c.text,
    paddingVertical: 16,
  },
  help: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: c.textMuted,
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

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCOUNT_TYPE_LABEL, archiveAccount, getAccount, getAccountSecrets } from '@/data/accounts';
import { listBanks } from '@/data/banks';
import { listCards } from '@/data/cards';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { copyAndClearLater } from '@/lib/clipboard';
import { confirm } from '@/lib/confirm';
import { useTimed } from '@/lib/use-timed';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { accountCopyText } from '@/data/copy-all';
import { CopyAllButton } from '@/ui/copy-all-button';
import { Header } from '@/ui/header';
import { HiddenNotes } from '@/ui/hidden-notes';
import { IconButton } from '@/ui/icon-button';
import { CopyIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { SecretActions } from '@/ui/secret-actions';
import { InfoRow, Section } from '@/ui/section';
import { fonts } from '@/ui/theme';
import { freshCheck } from '@/vault/fresh-check';
import { useCheckName } from '@/vault/use-check-name';

const REVEAL_MS = 25_000;
const NOTICE_MS = 4_000;

const groups = (n: string) => n.replace(/(.{4})(?=.)/g, '$1 ');

export default function AccountScreen() {
  const check = useCheckName();
  const colors = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, db } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [account, banks, people, cards] = await Promise.all([
          getAccount(db, id),
          listBanks(db),
          listPeople(db),
          listCards(db),
        ]);
        return { account, banks, people, cards: cards.filter((c) => c.linked_account_id === id) };
      },
      [id],
    ),
  );
  const [number, setNumber] = useTimed<string>(REVEAL_MS);
  const [customerId, setCustomerId] = useTimed<string>(REVEAL_MS);
  const [notice, setNotice] = useTimed<string>(NOTICE_MS);
  // Notes stay shown until the screen closes (or the app locks).
  const [notes, setNotes] = useState<string | null>(null);

  if (!data) return <SafeAreaView style={styles.screen} />;
  const { account } = data;
  if (!account) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title="Account" leave="back" />
        <Text style={styles.missing}>This account is no longer in the vault.</Text>
      </SafeAreaView>
    );
  }
  const bank = data.banks.find((b) => b.id === account.bank_id);
  const owner = data.people.find((p) => p.id === account.person_id)?.name ?? '';
  const type = ACCOUNT_TYPE_LABEL[account.type];

  async function secrets() {
    if (!db || !(await freshCheck())) return null;
    return getAccountSecrets(db, id);
  }

  async function copy(what: string, value: string) {
    await copyAndClearLater(value);
    setNotice(`${what} copied · clears in 45 s`);
  }

  async function archive() {
    if (!db) return;
    const ok = await confirm(
      'Archive this account?',
      'It leaves the wallet. Its details stay in the vault and in backups.',
      'Archive',
    );
    if (!ok) return;
    await archiveAccount(db, id);
    router.back();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={`${type} ••${account.last4}`}
        subtitle={`${bank?.name ?? ''} · ${owner}`}
        leave="back"
        right={
          <CopyAllButton
            label={`Copy all account details, asks for ${check}`}
            onPress={() =>
              void (async () => {
                const s = await secrets();
                if (!s) return;
                await copy('Account details', accountCopyText({ ...account, number: s.number }));
              })()
            }
          />
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        {notice ? <Notice text={notice} /> : null}
        <Section title="Account number">
          <InfoRow
            last={!account.customer_id_end}
            mono
            label="Account number"
            value={number ? groups(number) : `•••• •••• ${account.last4}`}
            right={
              <SecretActions
                what="account number"
                shown={number !== null}
                onShow={() =>
                  void secrets().then((s) => {
                    if (s) setNumber(s.number);
                  })
                }
                onHide={() => {
                  setNumber(null);
                }}
                onCopy={() => void secrets().then((s) => s && copy('Account number', s.number))}
              />
            }
          />
          {account.customer_id_end ? (
            <InfoRow
              last
              mono
              label="Customer ID"
              value={customerId ?? `••••••${account.customer_id_end}`}
              right={
                <SecretActions
                  what="customer ID"
                  shown={customerId !== null}
                  onShow={() =>
                    void secrets().then((s) => {
                      if (s?.customer_id) setCustomerId(s.customer_id);
                    })
                  }
                  onHide={() => {
                    setCustomerId(null);
                  }}
                  onCopy={() =>
                    void secrets().then(async (s) => {
                      if (s?.customer_id) await copy('Customer ID', s.customer_id);
                    })
                  }
                />
              }
            />
          ) : null}
        </Section>
        <Section title="For transfers">
          {account.holder_name ? (
            <InfoRow label="Account holder" value={account.holder_name} />
          ) : null}
          {account.ifsc ? (
            <InfoRow
              mono
              label="IFSC"
              value={account.ifsc}
              right={
                <IconButton
                  filled
                  label="Copy IFSC"
                  onPress={() => void copy('IFSC', account.ifsc ?? '')}
                >
                  <CopyIcon color={colors.text} />
                </IconButton>
              }
            />
          ) : null}
          {account.upi_id ? (
            <InfoRow
              label="UPI ID"
              value={account.upi_id}
              right={
                <IconButton
                  filled
                  label="Copy UPI ID"
                  onPress={() => void copy('UPI ID', account.upi_id ?? '')}
                >
                  <CopyIcon color={colors.text} />
                </IconButton>
              }
            />
          ) : null}
          {account.branch ? <InfoRow label="Branch" value={account.branch} /> : null}
          <InfoRow last label="Type" value={type} />
        </Section>
        {account.nominee || data.cards.length > 0 ? (
          <Section title="More">
            {account.nominee ? (
              <InfoRow label="Nominee" value={account.nominee} last={data.cards.length === 0} />
            ) : null}
            {data.cards.map((c, i) => (
              <InfoRow
                key={c.id}
                last={i === data.cards.length - 1}
                label="Debit card"
                value={`${c.name} ••${c.last4}`}
                onPress={() => {
                  router.push(`/card/${c.id}`);
                }}
              />
            ))}
          </Section>
        ) : null}
        {account.has_notes ? (
          <HiddenNotes
            notes={notes}
            onReveal={() =>
              void secrets().then((s) => {
                if (s) setNotes(s.notes ?? '');
              })
            }
          />
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.footerButton}>
          <Button variant="outline" label="Archive" onPress={() => void archive()} />
        </View>
        <View style={styles.footerButton}>
          <Button
            label="Edit"
            onPress={() => {
              router.push({ pathname: '/account/edit', params: { id } });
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
  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  footerButton: { flex: 1 },
}));

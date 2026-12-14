import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Buffer } from 'react-native-quick-crypto';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCOUNT_TYPE_LABEL, listArchivedAccounts, restoreAccount } from '@/data/accounts';
import { listBanks } from '@/data/banks';
import { listArchivedCards, restoreCard } from '@/data/cards';
import { formatDayMonth } from '@/data/dates';
import {
  deleteAccountForever,
  deleteCardForever,
  deleteGiftCardForever,
} from '@/data/delete-forever';
import { listArchivedGiftCards, restoreGiftCard } from '@/data/gift-cards';
import { giftLabel } from '@/data/gift-view';
import { formatRupees } from '@/data/money';
import { listPeople } from '@/data/people';
import { InUseError } from '@/data/store';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { TrashIcon } from '@/ui/icons';
import { ItemListSheet } from '@/ui/item-list-sheet';
import { Section } from '@/ui/section';
import { fonts } from '@/ui/theme';
import { useSession } from '@/vault/session';

interface Item {
  id: string;
  title: string;
  meta: string;
  /** The meta line in the delete sheet ("Credit card" rather than "Credit"). */
  detail: string;
  restore: () => Promise<void>;
  remove: (dek: Buffer) => Promise<void>;
}

export default function ArchivedScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, reload } = useVaultData(
    useCallback(async (db: Db) => {
      const [cards, accounts, gifts, banks, people] = await Promise.all([
        listArchivedCards(db),
        listArchivedAccounts(db),
        listArchivedGiftCards(db),
        listBanks(db),
        listPeople(db),
      ]);
      const bank = (id: string) => banks.find((b) => b.id === id)?.name ?? '';
      const person = (id: string) => people.find((p) => p.id === id)?.name ?? '';
      const when = (iso: string | null) => (iso ? `archived ${formatDayMonth(new Date(iso))}` : '');
      const cardMeta = (c: (typeof cards)[number], kind: string) =>
        [bank(c.bank_id), kind, person(c.person_id), when(c.archived_at)].join(' · ');
      return {
        cards: cards.map((c): Item => {
          const kind = c.kind === 'credit' ? 'Credit' : 'Debit';
          return {
            id: c.id,
            title: `${c.name} ••${c.last4}`,
            meta: cardMeta(c, kind),
            detail: cardMeta(c, `${kind} card`),
            restore: () => restoreCard(db, c.id),
            remove: (dek) => deleteCardForever(db, dek, c.id),
          };
        }),
        accounts: accounts.map((a): Item => ({
          id: a.id,
          title: `${ACCOUNT_TYPE_LABEL[a.type]} ••${a.last4}`,
          meta: [bank(a.bank_id), person(a.person_id), when(a.archived_at)].join(' · '),
          detail: [bank(a.bank_id), 'Account', person(a.person_id), when(a.archived_at)].join(
            ' · ',
          ),
          restore: () => restoreAccount(db, a.id),
          remove: (dek) => deleteAccountForever(db, dek, a.id),
        })),
        gifts: gifts.map((g): Item => {
          const used = g.used_up_at ? `used up ${formatDayMonth(new Date(g.used_up_at))}` : '';
          const meta = [`${formatRupees(g.balance_paise)} left`, g.owner, used].join(' · ');
          return {
            id: g.id,
            title: giftLabel(g),
            meta,
            detail: `Gift card · ${meta}`,
            restore: () => restoreGiftCard(db, g.id),
            remove: (dek) => deleteGiftCardForever(db, dek, g.id),
          };
        }),
      };
    }, []),
  );
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setDeleting(null);
    setProblem(null);
  };

  async function remove(it: Item) {
    const { dek } = useSession.getState();
    if (!dek) return;
    setBusy(true);
    try {
      await it.remove(dek);
      close();
      reload();
    } catch (e) {
      setProblem(e instanceof InUseError ? e.message : 'Nothing was deleted. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const list = (title: string, items: Item[]) =>
    items.length ? (
      <Section title={title}>
        {items.map((it, i) => (
          <View key={it.id} style={[styles.row, i < items.length - 1 && styles.divider]}>
            <View style={styles.texts}>
              <Text style={styles.title}>{it.title}</Text>
              <Text style={styles.meta}>{it.meta}</Text>
            </View>
            <View>
              <Button
                variant="outline"
                label="Restore"
                onPress={() => void it.restore().then(reload)}
              />
            </View>
            <IconButton
              label={`Delete ${it.title} forever`}
              onPress={() => {
                setDeleting(it);
              }}
            >
              <TrashIcon color={colors.danger} />
            </IconButton>
          </View>
        ))}
      </Section>
    ) : null;

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title="Archived"
        subtitle="Hidden from the wallet, gift cards and reminders"
        leave="back"
      />
      <ScrollView contentContainerStyle={styles.body}>
        {data && data.cards.length + data.accounts.length + data.gifts.length === 0 ? (
          <Text style={styles.help}>Nothing is archived.</Text>
        ) : null}
        {data ? list('Cards', data.cards) : null}
        {data ? list('Accounts', data.accounts) : null}
        {data ? list('Gift cards', data.gifts) : null}
        <Text style={styles.help}>
          Restore puts it back in the wallet as it was. Delete removes it from this phone for good;
          backups you exported still have it. Archived items stop a person from being removed; a
          bank goes with its archived items.
        </Text>
      </ScrollView>
      {deleting ? (
        <ItemListSheet
          title={`Delete ${deleting.title} forever?`}
          items={[{ id: deleting.id, title: deleting.title, meta: deleting.detail }]}
          note="This can’t be undone. A copy of your vault is saved on this phone first, and backups you exported still have it."
          onClose={close}
        >
          {problem ? (
            <Text accessibilityLiveRegion="polite" style={styles.problem}>
              {problem}
            </Text>
          ) : null}
          <Button
            variant="danger"
            label="Delete forever"
            busy={busy}
            onPress={() => void remove(deleting)}
          />
          <Button variant="text" label="Cancel" onPress={close} />
        </ItemListSheet>
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  meta: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  help: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  problem: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: c.danger },
}));

import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listAccounts } from '@/data/accounts';
import { listBanks } from '@/data/banks';
import { listCards } from '@/data/cards';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import { buildWallet, filterCount, NO_FILTERS, type WalletFilters } from '@/data/wallet';
import type { Db } from '@/db/types';
import { BankSheet } from '@/forms/bank-sheet';
import { openAddMenu } from '@/nav/add-menu';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { IconButton } from '@/ui/icon-button';
import { Chip } from '@/ui/chip';
import { ChevronIcon, CloseIcon, LockIcon, PlusIcon, SearchIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';
import { BankGroupCard } from '@/wallet/bank-group';
import { FilterSheet } from '@/wallet/filter-sheet';
import { WalletRowView } from '@/wallet/wallet-row';
import { lock } from '@/vault/session';

const load = async (db: Db) => {
  const [banks, people, accounts, cards] = await Promise.all([
    listBanks(db),
    listPeople(db),
    listAccounts(db),
    listCards(db),
  ]);
  return { banks, people, accounts, cards };
};

// Opacity steps of the fade at the end of the people chips (no gradient dependency).
const FADE = [0.15, 0.35, 0.55, 0.75, 0.9, 1];

// The tab bar below takes the bottom inset.
const EDGES = ['top', 'left', 'right'] as const;

// shortcut: open banks are remembered until the app is closed; persist them if that's wanted.
const openBanks = new Set<string>();

export default function WalletScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, reload, failed } = useVaultData(load);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<WalletFilters>(NO_FILTERS);
  const [open, setOpen] = useState(() => new Set(openBanks));
  // Folded person headings ("bankId:personId"); kept while the screen is mounted, not saved.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [editBank, setEditBank] = useState<string | undefined>();
  const [slow, setSlow] = useState(false);
  // Overview's number tiles open this list with a Type filter (?type=credit|debit|account),
  // applied once per visit; the param is then cleared so the same tile works again.
  const { type } = useLocalSearchParams<{ type?: string }>();
  const [seenType, setSeenType] = useState(type);
  if (type !== seenType) {
    setSeenType(type);
    if (type === 'credit' || type === 'debit' || type === 'account') {
      setFilters({ ...NO_FILTERS, type });
    }
  }
  useEffect(() => {
    if (type) router.setParams({ type: undefined });
  }, [type]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSlow(true);
    }, 500);
    return () => {
      clearTimeout(t);
    };
  }, []);

  const toggle = (id: string) => {
    if (openBanks.has(id)) openBanks.delete(id);
    else openBanks.add(id);
    setOpen(new Set(openBanks));
  };
  const setAll = (ids: string[]) => {
    openBanks.clear();
    ids.forEach((id) => openBanks.add(id));
    setOpen(new Set(openBanks));
  };
  const foldPerson = (key: string) => {
    setFolded((f) => {
      const next = new Set(f);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };
  const pickPerson = (personId: string | null) => () => {
    setFilters((f) => ({ ...f, personId }));
  };
  const clearAll = () => {
    setQuery('');
    setFilters(NO_FILTERS);
  };

  const wallet = data && buildWallet({ ...data, query, filters, today: new Date() });
  const empty = data && data.accounts.length + data.cards.length === 0;
  // A person chip is a view, not a search: banks stay folded under it.
  const narrowed = query.trim() !== '' || filterCount(filters) > 0;
  const shown =
    wallet?.results?.length ??
    wallet?.groups.reduce((n, g) => n + g.sections.reduce((m, s) => m + s.count, 0), 0) ??
    0;
  const person = data?.people.find((p) => p.id === filters.personId);
  // Searching or filtering shows every match; otherwise banks stay folded unless opened.
  const isOpen = (id: string) => narrowed || open.has(id);
  const bankIds = wallet?.groups.map((g) => g.bank.id) ?? [];
  // One link: Expand all until every bank is open, then Collapse all.
  const allOpen = bankIds.length > 0 && bankIds.every((id) => open.has(id));

  const header = (
    <Header
      title="Banks"
      right={
        <IconButton label="Lock now" onPress={() => void lock()}>
          <LockIcon color={colors.text} />
        </IconButton>
      }
    />
  );

  if (failed && !data) {
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
        <View style={styles.center}>
          <Text style={styles.bigTitle}>Couldn’t open your data</Text>
          <Text style={styles.note}>
            The vault unlocked, but its data didn’t load. Your data and backups are untouched.
          </Text>
          <Button label="Try again" onPress={reload} />
        </View>
      </SafeAreaView>
    );
  }
  if (!data) {
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
        {slow ? (
          <View style={styles.body}>
            <Text accessibilityRole="text" style={styles.note}>
              Opening your vault
            </Text>
            <View style={styles.skeletonSearch} />
            <View style={styles.chipsRow}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={styles.skeletonChip} />
              ))}
            </View>
            {[0, 1, 2].map((i) => (
              <View key={i} style={styles.skeleton} />
            ))}
          </View>
        ) : null}
      </SafeAreaView>
    );
  }
  if (empty) {
    return (
      <SafeAreaView edges={EDGES} style={styles.screen}>
        {header}
        <View style={styles.center}>
          <Text style={styles.bigTitle}>Your vault is empty</Text>
          <Text style={styles.note}>
            Add the family’s cards and bank accounts. Everything stays on this phone, encrypted.
          </Text>
          <Button
            label="Add a card or account"
            icon={<PlusIcon color={colors.onAccent} />}
            onPress={openAddMenu}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.search}>
          <SearchIcon color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search cards and accounts"
            placeholder="Search bank, card, last 4"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            style={styles.searchInput}
          />
          {query ? (
            <IconButton
              label="Clear search"
              onPress={() => {
                setQuery('');
              }}
            >
              <CloseIcon size={18} color={colors.textMuted} />
            </IconButton>
          ) : null}
        </View>
        {/* Only the people scroll, fading out under Filter, which stays pinned at the end. */}
        <View style={styles.chipRow}>
          <View style={styles.chipsBox}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              keyboardShouldPersistTaps="handled"
            >
              <Chip
                large
                label="Everyone"
                selected={filters.personId === null}
                onPress={pickPerson(null)}
              />
              {data.people.map((p) => (
                <Chip
                  key={p.id}
                  large
                  label={p.name}
                  selected={filters.personId === p.id}
                  onPress={pickPerson(p.id)}
                />
              ))}
            </ScrollView>
            <View pointerEvents="none" style={styles.fade}>
              {FADE.map((o) => (
                <View
                  key={o}
                  style={[styles.fadeStep, { backgroundColor: colors.bg, opacity: o }]}
                />
              ))}
            </View>
          </View>
          <FilterSheet filters={filters} banks={data.banks} onChange={setFilters} />
        </View>
        {wallet?.banner ? (
          <Pressable
            onPress={() => {
              if (wallet.banner) router.push(wallet.banner.href);
            }}
            accessibilityRole="link"
            accessibilityLabel={`${wallet.banner.title}. ${wallet.banner.sub}`}
            style={[styles.banner, wallet.banner.tone === 'bad' && styles.bannerBad]}
          >
            <View style={styles.bannerText}>
              <Text style={[styles.bannerTitle, wallet.banner.tone === 'bad' && styles.bad]}>
                {wallet.banner.title}
              </Text>
              <Text style={styles.bannerSub}>{wallet.banner.sub}</Text>
            </View>
            <ChevronIcon color={wallet.banner.tone === 'bad' ? colors.danger : colors.warn} />
          </Pressable>
        ) : null}
        {wallet?.groups.length === 0 || wallet?.results?.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.bigTitle}>
              {query.trim() ? `Nothing matches “${query.trim()}”` : 'Nothing matches'}
            </Text>
            <Text style={styles.note}>
              Search looks at bank, card name, nickname and the last 4 digits, within the filters
              you picked.
            </Text>
            <Button variant="outline" label="Clear search and filters" onPress={clearAll} />
          </View>
        ) : (
          <View style={styles.listHead}>
            <Text accessibilityRole="header" style={styles.listTitle}>
              {narrowed
                ? `${String(shown)} ${shown === 1 ? 'match' : 'matches'}`
                : `${String(wallet?.groups.length ?? 0)} bank${wallet?.groups.length === 1 ? '' : 's'} · ${person?.name ?? 'A–Z'}`}
            </Text>
            {narrowed ? (
              <Pressable accessibilityRole="button" onPress={clearAll} style={styles.link}>
                <Text style={styles.linkText}>Clear</Text>
              </Pressable>
            ) : allOpen ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setAll([]);
                }}
                style={styles.link}
              >
                <Text style={styles.linkText}>Collapse all</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setAll(bankIds);
                }}
                style={styles.link}
              >
                <Text style={styles.linkText}>Expand all</Text>
              </Pressable>
            )}
          </View>
        )}
        {wallet?.results ? (
          wallet.results.length > 0 ? (
            <View accessibilityLabel="Search results" style={styles.results}>
              {wallet.results.map((r, i) => (
                <Fragment key={r.id}>
                  {i > 0 ? <View style={styles.inset} /> : null}
                  <WalletRowView row={r} />
                </Fragment>
              ))}
            </View>
          ) : null
        ) : (
          wallet?.groups.map((g) => (
            <BankGroupCard
              key={g.bank.id}
              group={g}
              open={isOpen(g.bank.id)}
              onToggle={() => {
                toggle(g.bank.id);
              }}
              onEditBank={setEditBank}
              isFolded={(pid) => folded.has(`${g.bank.id}:${pid}`)}
              onFoldPerson={(pid) => {
                foldPerson(`${g.bank.id}:${pid}`);
              }}
            />
          ))
        )}
      </ScrollView>
      {editBank ? (
        <BankSheet
          bankId={editBank}
          onClose={() => {
            setEditBank(undefined);
            reload();
          }}
        />
      ) : null}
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
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipsBox: { flex: 1, minWidth: 0, overflow: 'hidden' },
  chips: { gap: 8, paddingRight: 28 },
  fade: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 36, flexDirection: 'row' },
  fadeStep: { flex: 1 },
  results: { backgroundColor: c.surface, borderRadius: 22, paddingHorizontal: 16 },
  inset: { height: 1, marginLeft: 52, backgroundColor: c.divider },
  listTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: c.textMuted,
  },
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
  bannerBad: { backgroundColor: c.dangerSoft },
  bannerText: { flex: 1, gap: 1 },
  bannerTitle: { fontFamily: fonts.bodySemi, fontSize: 14, color: c.warn },
  bad: { color: c.danger },
  bannerSub: { fontFamily: fonts.body, fontSize: 12, color: c.textSoft },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  linkText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
  center: { flex: 1, justifyContent: 'center', gap: 14, padding: 24 },
  bigTitle: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: c.text,
    textAlign: 'center',
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: c.textMuted,
    textAlign: 'center',
  },
  skeletonSearch: { height: 48, borderRadius: 24, backgroundColor: c.surface },
  chipsRow: { flexDirection: 'row', gap: 8 },
  skeletonChip: { width: 76, height: 44, borderRadius: 22, backgroundColor: c.surface },
  skeleton: { height: 72, borderRadius: 22, backgroundColor: c.surface },
}));

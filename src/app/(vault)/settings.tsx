import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { lastExport, listLocalCopies, localCopyDate } from '@/backup/backup-files';
import { listArchivedAccounts } from '@/data/accounts';
import { listBanks } from '@/data/banks';
import { listArchivedCards } from '@/data/cards';
import { brandsSummary, listGiftBrands } from '@/data/gift-brands';
import { listArchivedGiftCards } from '@/data/gift-cards';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { ExportBanner, ExportSheet, useExport } from '@/settings/backup-section';
import { RemindersOffBanner } from '@/settings/reminders-off';
import {
  archivedSummary,
  backupSummary,
  banksSummary,
  peopleSummary,
  securitySummary,
} from '@/settings/summaries';
import { makeStyles } from '@/ui/appearance';
import { Header } from '@/ui/header';
import { NavRow } from '@/ui/nav-row';
import { Section } from '@/ui/section';
import { Segmented } from '@/ui/segmented';
import { fonts } from '@/ui/theme';
import { setPref, useSession } from '@/vault/session';
import { isFingerprintOn } from '@/vault/vault-service';

const APPEARANCE_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const;

const load = async (db: Db) => {
  const [people, banks, brands, cards, accounts, gifts, last, fingerprint] = await Promise.all([
    listPeople(db),
    listBanks(db),
    listGiftBrands(db),
    listArchivedCards(db),
    listArchivedAccounts(db),
    listArchivedGiftCards(db),
    lastExport(db),
    isFingerprintOn(),
  ]);
  const [copy] = listLocalCopies();
  return {
    people,
    banks: banks.length,
    brands: brandsSummary(brands),
    archived: cards.length + accounts.length + gifts.length,
    last,
    lastCopy: copy ? localCopyDate(copy) : null,
    fingerprint,
  };
};

/** Profile: a short index; each row opens a page one level deeper. */
export default function SettingsScreen() {
  const styles = useStyles();
  const { data, reload } = useVaultData(load);
  const prefs = useSession((s) => s.prefs);
  const exp = useExport(reload);
  const go =
    (href: '/banks' | '/gift-brands' | '/people' | '/security' | '/backup' | '/archived') => () => {
      router.push(href);
    };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <Header title="Profile" />
      <ScrollView contentContainerStyle={styles.body}>
        <RemindersOffBanner />
        {data ? (
          <>
            <ExportBanner last={data.last} onExport={() => void exp.run()} />
            <Section>
              <NavRow label="Banks" summary={banksSummary(data.banks)} onPress={go('/banks')} />
              <NavRow label="Gift card brands" summary={data.brands} onPress={go('/gift-brands')} />
              <NavRow
                last
                label="People"
                summary={peopleSummary(data.people)}
                onPress={go('/people')}
              />
            </Section>
            <Section>
              <NavRow
                label="Security"
                summary={securitySummary(data.fingerprint, prefs.lockDelayMs)}
                onPress={go('/security')}
              />
              <NavRow
                last
                label="Backup and restore"
                summary={backupSummary(data.last, data.lastCopy, new Date())}
                onPress={go('/backup')}
              />
            </Section>
          </>
        ) : null}
        <Section>
          <View style={styles.appearance}>
            <Text style={styles.rowLabel}>Appearance</Text>
            <Segmented
              label="Appearance"
              value={prefs.appearance}
              options={APPEARANCE_OPTIONS}
              onChange={(v) => void setPref('appearance', v)}
            />
          </View>
        </Section>
        {data ? (
          <Section>
            <NavRow
              last
              label="Archived"
              summary={archivedSummary(data.archived)}
              onPress={go('/archived')}
            />
          </Section>
        ) : null}
        <Text style={styles.footer}>Tijori 1.0 · no internet access</Text>
      </ScrollView>
      <ExportSheet exp={exp} />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 18 },
  appearance: { paddingVertical: 14, gap: 10 },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  footer: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: c.textMuted,
    textAlign: 'center',
  },
}));

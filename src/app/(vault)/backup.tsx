import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exportName, lastExport, listLocalCopies, localCopyDate } from '@/backup/backup-files';
import { formatDate } from '@/data/dates';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { ExportSheet, useExport } from '@/settings/backup-section';
import { copyWhen } from '@/settings/summaries';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { NavRow } from '@/ui/nav-row';
import { InfoRow, Section } from '@/ui/section';
import { fonts } from '@/ui/theme';

const load = async (db: Db) => {
  const [copy] = listLocalCopies();
  return { last: await lastExport(db), lastCopy: copy ? localCopyDate(copy) : null };
};

/** Profile → Backup and restore: copies on the phone, export, restore. */
export default function BackupScreen() {
  const styles = useStyles();
  const { data, reload } = useVaultData(load);
  const exp = useExport(reload);
  const copy = data?.lastCopy ? `Last copy ${copyWhen(data.lastCopy, new Date())} · ` : '';

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="Backup and restore" leave="back" />
      <ScrollView contentContainerStyle={styles.body}>
        <Section title="On this phone">
          <InfoRow
            last
            label="Copy on this phone"
            value={`${copy}after every change · last 7 kept`}
          />
        </Section>
        <View style={styles.group}>
          <Section title="Export">
            <InfoRow
              last
              label="Last export"
              value={
                data?.last
                  ? `${formatDate(data.last)} · ${exportName(data.last)}`
                  : 'No backup exported yet'
              }
            />
          </Section>
          <Button label="Export encrypted backup" onPress={() => void exp.run()} busy={exp.busy} />
          <Text style={styles.small}>
            Saves one locked file to any folder you pick. It opens only with your master password or
            recovery key.
          </Text>
        </View>
        <Section title="Restore">
          <NavRow
            last
            label="Restore from a backup"
            summary="New phone, reinstall, or undo a mistake"
            onPress={() => {
              router.push('/restore');
            }}
          />
        </Section>
      </ScrollView>
      <ExportSheet exp={exp} />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  group: { gap: 8 },
  small: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
}));

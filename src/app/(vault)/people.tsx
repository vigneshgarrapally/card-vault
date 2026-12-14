import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  addPerson,
  deletePerson,
  listPeopleWithCounts,
  renamePerson,
  type Person,
} from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import { NameSheet } from '@/forms/name-sheet';
import { personSummary } from '@/settings/summaries';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { PlusIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { Section } from '@/ui/section';
import { fonts } from '@/ui/theme';

/** Profile → People: Self (fixed) and the relations the user added. */
export default function PeopleScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { data, db, reload } = useVaultData(listPeopleWithCounts);
  const [editing, setEditing] = useState<Person | 'new' | null>(null);

  return (
    <SafeAreaView style={styles.screen}>
      <Header title="People" subtitle="Who each card and account belongs to" leave="back" />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.group}>
          <Section>
            {data?.map((p, i) => {
              const summary = personSummary(p);
              const last = i === data.length - 1;
              return p.is_self ? (
                <View
                  key={p.id}
                  accessible
                  accessibilityLabel={`Self, fixed, ${summary}`}
                  style={[styles.row, !last && styles.divider]}
                >
                  <View style={styles.nameLine}>
                    <Text style={styles.name}>Self</Text>
                    <Text style={styles.badge}>Fixed</Text>
                  </View>
                  <Text style={styles.summary}>{summary}</Text>
                </View>
              ) : (
                <NavRow
                  key={p.id}
                  last={last}
                  label={p.name}
                  summary={summary}
                  onPress={() => {
                    setEditing(p);
                  }}
                />
              );
            })}
          </Section>
          <Text style={styles.note}>
            Self can’t be removed. Someone who still owns cards, accounts or gift cards can’t be
            deleted; move or archive those first.
          </Text>
        </View>
        <Button
          variant="outline"
          label="Add a person"
          icon={<PlusIcon size={18} color={colors.text} />}
          onPress={() => {
            setEditing('new');
          }}
        />
      </ScrollView>
      {editing && db ? (
        <NameSheet
          title={editing === 'new' ? 'New person' : 'Edit person'}
          initial={editing === 'new' ? '' : editing.name}
          onClose={() => {
            setEditing(null);
            reload();
          }}
          onSave={async (name) => {
            if (editing === 'new') await addPerson(db, name);
            else await renamePerson(db, editing.id, name);
          }}
          onDelete={editing === 'new' ? undefined : () => deletePerson(db, editing.id)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  group: { gap: 8 },
  row: { minHeight: 64, paddingVertical: 8, justifyContent: 'center', gap: 2 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.divider },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  badge: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: c.chip,
    color: c.textSoft,
  },
  summary: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  note: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
}));

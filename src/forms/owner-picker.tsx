import { useState } from 'react';
import { Text, View } from 'react-native';

import { addPerson, type Person } from '@/data/people';
import { makeStyles } from '@/ui/appearance';
import { Chip } from '@/ui/chip';
import { fonts } from '@/ui/theme';
import { useSession } from '@/vault/session';

import { NameSheet } from './name-sheet';

interface Props {
  people: Person[];
  value: string;
  onChange: (personId: string) => void;
  /** Called after "+ New" added someone, so the caller can reload its people. */
  onAdded: () => void;
}

/** "Belongs to": one chip per person, plus "+ New". */
export function OwnerPicker({ people, value, onChange, onAdded }: Props) {
  const styles = useStyles();
  const db = useSession((s) => s.db);
  const [adding, setAdding] = useState(false);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Belongs to" style={styles.wrap}>
      <Text style={styles.label}>Belongs to</Text>
      <View style={styles.chips}>
        {people.map((p) => (
          <Chip
            key={p.id}
            label={p.name}
            selected={p.id === value}
            onPress={() => {
              onChange(p.id);
            }}
          />
        ))}
        <Chip
          label="+ New"
          accessibilityLabel="Add a person"
          add
          onPress={() => {
            setAdding(true);
          }}
        />
      </View>
      {adding ? (
        <NameSheet
          title="New person"
          onClose={() => {
            setAdding(false);
          }}
          onSave={async (name) => {
            if (!db) return;
            onChange(await addPerson(db, name));
            onAdded();
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { gap: 8 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));

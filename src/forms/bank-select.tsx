import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { bankOptions, type BankChoice } from '@/data/bank-catalog';
import type { Bank } from '@/data/banks';
import { makeStyles, useTheme } from '@/ui/appearance';
import { BankTile } from '@/ui/bank-tile';
import { ChevronIcon, SearchIcon } from '@/ui/icons';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';

import { BankSheet } from './bank-sheet';

interface Props {
  banks: Bank[];
  /** A bank id, or "catalog:<name>" for a built-in bank (created on save, see resolveBankId). */
  value: string;
  onChange: (id: string) => void;
  /** After a new bank was saved: reload the list (the new bank is already selected). */
  onAdded: () => void;
  error?: string | undefined;
}

/** The Bank field: a tall sheet with search, your banks first, then the built-in ones. */
export function BankSelect({ banks, value, onChange, onAdded, error }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const options = bankOptions(banks);
  const current = options.find((o) => o.value === value);
  const q = query.trim().toLowerCase();
  const shown = options.filter((o) => o.label.toLowerCase().includes(q));
  const exact = options.some((o) => o.label.toLowerCase() === q);

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const row = (o: BankChoice) => (
    <Pressable
      key={o.value}
      accessibilityRole="button"
      accessibilityLabel={o.label}
      accessibilityState={{ selected: o.value === value }}
      onPress={() => {
        close();
        onChange(o.value);
      }}
      style={styles.row}
    >
      <BankTile name={o.label} short_code={o.short_code} color={o.color} size={36} />
      <Text style={[styles.rowText, o.value === value && styles.on]}>{o.label}</Text>
    </Pressable>
  );
  const mine = shown.filter((o) => o.mine);
  const builtIn = shown.filter((o) => !o.mine);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Bank</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Bank: ${current?.label ?? 'Choose'}`}
        accessibilityHint={error}
        onPress={() => {
          setOpen(true);
        }}
        style={[styles.field, error ? styles.errorBorder : null]}
      >
        <Text numberOfLines={1} style={[styles.value, !current && styles.placeholder]}>
          {current?.label ?? 'Choose'}
        </Text>
        <View style={styles.chevron}>
          <ChevronIcon color={colors.textMuted} size={16} />
        </View>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Sheet visible={open} title="Bank" onClose={close}>
        <View style={styles.search}>
          <SearchIcon color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search banks"
            value={query}
            onChangeText={setQuery}
            placeholder="Search banks"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
        </View>
        {mine.length ? <Text style={styles.section}>Your banks</Text> : null}
        {mine.map(row)}
        {builtIn.length ? <Text style={styles.section}>All banks</Text> : null}
        {builtIn.map(row)}
        {!exact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={q ? `Add a new bank named ${query.trim()}` : '+ New bank'}
            onPress={() => {
              close();
              setAdding(query.trim());
            }}
            style={styles.row}
          >
            <Text style={[styles.rowText, styles.on]}>
              {q ? `+ Add a new bank named “${query.trim()}”` : '+ New bank'}
            </Text>
          </Pressable>
        ) : null}
      </Sheet>
      {adding !== null ? (
        <BankSheet
          bankId={null}
          initialName={adding}
          onClose={(id) => {
            setAdding(null);
            if (id) {
              onChange(id);
              onAdded();
            }
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { gap: 6, flex: 1 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  field: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  value: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: c.text },
  placeholder: { color: c.textMuted },
  chevron: { transform: [{ rotate: '90deg' }] },
  errorBorder: { borderWidth: 1.5, borderColor: c.danger },
  error: { fontSize: 12, lineHeight: 17, fontFamily: fonts.body, color: c.danger },
  search: {
    height: 48,
    borderRadius: 24,
    backgroundColor: c.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: c.text },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    color: c.textMuted,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1, fontFamily: fonts.body, fontSize: 16, color: c.text },
  on: { color: c.accentText, fontFamily: fonts.bodySemi },
}));

import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { brandOptions, pickerSections, type BrandOption, type GiftBrand } from '@/data/gift-brands';
import { plural } from '@/data/wallet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { GiftTile } from '@/gifts/gift-row';
import { Button } from '@/ui/button';
import { ChevronIcon, PlusIcon, SearchIcon } from '@/ui/icons';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';

import { BrandSheet } from './brand-sheet';

interface Props {
  brands: GiftBrand[];
  /** A brand id; '' until picked. */
  value: string;
  onChange: (id: string) => void;
  /** After a custom brand was added: reload the list (the new brand is already picked). */
  onAdded: () => void;
  error?: string | undefined;
}

const Tile = ({ o }: { o: BrandOption }) => (
  <GiftTile brand={o.name} category={o.category} size={36} />
);

/** The gift card's Brand field (design 12c, 12e–12g): like the bank picker, by category. */
export function BrandSelect({ brands, value, onChange, onAdded, error }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const options = brandOptions(brands);
  const current = options.find((o) => o.id === value);
  const sections = pickerSections(options, brands, query);
  const q = query.trim();
  const exact = options.some((o) => o.name.toLowerCase() === q.toLowerCase());

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const row = (o: BrandOption, recent: boolean) => (
    <Pressable
      key={`${recent ? 'r' : 'c'}${o.id}`}
      accessibilityRole="button"
      accessibilityLabel={recent ? `${o.name}, ${plural(o.cards, 'card')}` : o.name}
      accessibilityState={{ selected: o.id === value }}
      onPress={() => {
        close();
        onChange(o.id);
      }}
      style={styles.row}
    >
      <Tile o={o} />
      <View style={styles.rowTexts}>
        <Text style={[styles.rowText, o.id === value && styles.on]}>{o.name}</Text>
        {recent ? <Text style={styles.sub}>{plural(o.cards, 'card')}</Text> : null}
      </View>
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Brand</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Brand: ${current?.name ?? 'Choose'}`}
        accessibilityHint={error}
        onPress={() => {
          setOpen(true);
        }}
        style={[styles.field, error ? styles.errorBorder : null]}
      >
        {current ? <Tile o={current} /> : null}
        <Text numberOfLines={1} style={[styles.value, !current && styles.placeholder]}>
          {current?.name ?? 'Choose'}
        </Text>
        <View style={styles.chevron}>
          <ChevronIcon color={colors.textMuted} size={16} />
        </View>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Sheet visible={open} title="Brand" onClose={close}>
        <View style={styles.search}>
          <SearchIcon color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search brands"
            value={query}
            onChangeText={setQuery}
            placeholder="Search brands"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
        </View>
        {sections.map((s) => (
          <View key={s.title}>
            <Text accessibilityRole="header" style={styles.section}>
              {s.title}
            </Text>
            {s.options.map((o) => row(o, s.title === 'Recent'))}
          </View>
        ))}
        <Text accessibilityRole="header" style={styles.section}>
          Custom
        </Text>
        <Button
          variant="outline"
          label={q && !exact ? `Add “${q}” as a custom brand` : 'Add a custom brand'}
          icon={<PlusIcon size={18} color={colors.text} />}
          onPress={() => {
            close();
            setAdding(exact ? '' : q);
          }}
        />
        <Text style={styles.sub}>
          Not in the list? Add it by name. Brands you add show under their category, or under Other.
        </Text>
      </Sheet>
      {adding !== null ? (
        <BrandSheet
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
  wrap: { gap: 6 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  field: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    paddingLeft: 6,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  value: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: c.text, paddingLeft: 6 },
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
    marginBottom: 4,
  },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTexts: { flex: 1, gap: 2 },
  rowText: { fontFamily: fonts.body, fontSize: 16, color: c.text },
  sub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.textMuted },
  on: { color: c.accentText, fontFamily: fonts.bodySemi },
}));

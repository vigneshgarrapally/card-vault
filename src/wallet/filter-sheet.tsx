import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { filterCount, NO_FILTERS, type WalletFilters, type WalletType } from '@/data/wallet';
import { PICKABLE_NETWORKS } from '@/data/networks';
import { NETWORK_LABEL } from '@/data/validation';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { FilterIcon } from '@/ui/icons';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';

const TYPES: { value: WalletType; label: string }[] = [
  { value: 'credit', label: 'Credit' },
  { value: 'debit', label: 'Debit' },
  { value: 'account', label: 'Accounts' },
];
const NETWORKS = PICKABLE_NETWORKS.map((n) => ({ value: n, label: NETWORK_LABEL[n] }));

interface Props {
  filters: WalletFilters;
  banks: readonly { id: string; short_code: string }[];
  onChange: (f: WalletFilters) => void;
}

/** The Filter chip (last in the person row) and its sheet: Bank, Type and Network. */
export function FilterSheet({ filters, banks, onChange }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const count = filterCount(filters);
  const set =
    <K extends 'bankId' | 'type' | 'network'>(k: K, v: WalletFilters[K]) =>
    () => {
      onChange({ ...filters, [k]: filters[k] === v ? null : v });
    };
  const close = () => {
    setOpen(false);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Filter by bank, type or network, ${count ? `${String(count)} on` : 'none on'}`}
        onPress={() => {
          setOpen(true);
        }}
        style={[styles.chip, count > 0 && styles.chipOn]}
      >
        <FilterIcon color={count > 0 ? colors.onAccent : colors.text} />
        <Text style={[styles.label, count > 0 && styles.labelOn]}>
          {count > 0 ? `Filter · ${String(count)}` : 'Filter'}
        </Text>
      </Pressable>
      <Sheet visible={open} title="Filter" onClose={close}>
        <Group title="Bank">
          {banks.map((b) => (
            <Chip
              key={b.id}
              label={b.short_code}
              selected={filters.bankId === b.id}
              onPress={set('bankId', b.id)}
            />
          ))}
        </Group>
        <Group title="Type">
          {TYPES.map((t) => (
            <Chip
              key={t.value}
              label={t.label}
              selected={filters.type === t.value}
              onPress={set('type', t.value)}
            />
          ))}
        </Group>
        <Group title="Network">
          {NETWORKS.map((n) => (
            <Chip
              key={n.value}
              label={n.label}
              selected={filters.network === n.value}
              onPress={set('network', n.value)}
            />
          ))}
        </Group>
        <Button label="Done" onPress={close} />
        {count > 0 ? (
          <Button
            variant="text"
            label="Clear filters"
            onPress={() => {
              onChange({ ...NO_FILTERS, personId: filters.personId });
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  chip: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: { backgroundColor: c.accent, borderColor: c.accentText },
  label: { fontFamily: fonts.bodyMedium, fontSize: 14, color: c.text },
  labelOn: { fontFamily: fonts.bodySemi, color: c.onAccent },
  group: { gap: 8 },
  groupTitle: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.textMuted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));

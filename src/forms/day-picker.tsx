import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ordinal } from '@/data/dates';
import { makeStyles, useTheme } from '@/ui/appearance';
import { ChevronIcon } from '@/ui/icons';
import { Sheet } from '@/ui/sheet';
import { fonts } from '@/ui/theme';

interface Props {
  label: string;
  value: number | null;
  onChange: (day: number | null) => void;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** A day-of-month field: a 1–31 grid in a sheet, plus "Not set". */
export function DayPicker({ label, value, onChange }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const shown = value === null ? 'Not set' : ordinal(value);
  const pick = (d: number | null) => () => {
    setOpen(false);
    onChange(d);
  };
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        onPress={() => {
          setOpen(true);
        }}
        style={styles.field}
      >
        <Text style={[styles.value, value === null && styles.placeholder]}>{shown}</Text>
        <View style={styles.chevron}>
          <ChevronIcon color={colors.textMuted} size={16} />
        </View>
      </Pressable>
      <Sheet
        visible={open}
        title={label}
        onClose={() => {
          setOpen(false);
        }}
      >
        <View style={styles.grid}>
          {DAYS.map((d) => (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={ordinal(d)}
              accessibilityState={{ selected: d === value }}
              onPress={pick(d)}
              style={[styles.day, d === value && styles.dayOn]}
            >
              <Text style={[styles.dayText, d === value && styles.dayTextOn]}>{d}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.note}>Months with fewer days use their last day.</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not set"
          onPress={pick(null)}
          style={styles.clear}
        >
          <Text style={styles.clearText}>Not set</Text>
        </Pressable>
      </Sheet>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: {
    width: '12.5%',
    aspectRatio: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.chip,
  },
  dayOn: { backgroundColor: c.accent },
  dayText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
  dayTextOn: { color: c.onAccent, fontFamily: fonts.bodySemi },
  note: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  clear: { minHeight: 44, justifyContent: 'center' },
  clearText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: c.text },
}));

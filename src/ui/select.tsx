import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { ChevronIcon } from './icons';
import { Sheet } from './sheet';
import { fonts } from './theme';

interface Option<T> {
  value: T;
  label: string;
}

interface Props<T> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string | undefined;
  /** Adds a last "+ …" row, e.g. "+ New bank". */
  addLabel?: string;
  onAdd?: () => void;
}

/** A field that opens a list to pick from (the design's dropdowns). */
export function Select<T>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose',
  error,
  addLabel,
  onAdd,
}: Props<T>) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        accessibilityHint={error}
        onPress={() => {
          setOpen(true);
        }}
        style={[styles.field, error ? styles.errorBorder : null]}
      >
        <Text numberOfLines={1} style={[styles.value, !current && styles.placeholder]}>
          {current?.label ?? placeholder}
        </Text>
        <View style={styles.chevron}>
          <ChevronIcon color={colors.textMuted} size={16} />
        </View>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Sheet
        visible={open}
        title={label}
        onClose={() => {
          setOpen(false);
        }}
      >
        {options.map((o) => (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: o.value === value }}
            onPress={pick(() => {
              onChange(o.value);
            })}
            style={styles.option}
          >
            <Text style={[styles.optionText, o.value === value && styles.optionOn]}>{o.label}</Text>
          </Pressable>
        ))}
        {addLabel && onAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={addLabel}
            onPress={pick(onAdd)}
            style={styles.option}
          >
            <Text style={[styles.optionText, styles.optionOn]}>{addLabel}</Text>
          </Pressable>
        ) : null}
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
  errorBorder: { borderWidth: 1.5, borderColor: c.danger },
  error: { fontSize: 12, lineHeight: 17, fontFamily: fonts.body, color: c.danger },
  option: { minHeight: 48, justifyContent: 'center' },
  optionText: { fontFamily: fonts.body, fontSize: 16, color: c.text },
  optionOn: { color: c.accentText, fontFamily: fonts.bodySemi },
}));

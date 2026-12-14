import { useState } from 'react';
import { Text, View } from 'react-native';

import { GIFT_CATEGORIES } from '@/data/gift-brand-catalog';
import { deleteGiftBrand, saveCustomBrand, type GiftBrand } from '@/data/gift-brands';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { useSession } from '@/vault/session';

interface Props {
  /** Edit this custom brand (with Delete); none: add one. */
  brand?: GiftBrand | undefined;
  /** New brand: start with this name (typed into the brand search). */
  initialName?: string;
  /** Gets the saved brand's id; nothing when cancelled or deleted. */
  onClose: (savedId?: string) => void;
}

/** Add a custom brand (design 12g) or edit one (Profile → Gift card brands). Mount only while open. */
export function BrandSheet({ brand, initialName = '', onClose }: Props) {
  const db = useSession((s) => s.db);
  const styles = useStyles();
  const [name, setName] = useState(brand?.name ?? initialName);
  const [category, setCategory] = useState<string>(brand?.category ?? 'other');
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (fn: () => Promise<string | undefined>) => {
    try {
      onClose(await fn());
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  return (
    <Sheet
      visible
      title={brand ? 'Edit brand' : 'Add a custom brand'}
      onClose={() => {
        onClose();
      }}
    >
      <TextField
        label="Name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          setProblem(null);
        }}
        autoCapitalize="words"
        autoFocus={!brand}
        placeholder="e.g. Lulu Mall"
        error={problem}
      />
      <Text style={styles.label}>Category (optional)</Text>
      <View style={styles.chips}>
        {GIFT_CATEGORIES.map((c) => (
          <Chip
            key={c.key}
            label={c.label}
            selected={category === c.key}
            onPress={() => {
              setCategory(c.key);
            }}
          />
        ))}
      </View>
      <Text style={styles.hint}>
        The category only places it in the brand list. Leave it on Other if none fits.
      </Text>
      <View style={styles.actions}>
        <Button
          label={brand ? 'Save brand' : 'Add brand'}
          disabled={!name.trim()}
          onPress={() => {
            if (db) void run(() => saveCustomBrand(db, { name, category }, brand?.id));
          }}
        />
        {brand ? (
          <Button
            variant="outline"
            label="Delete brand"
            onPress={() => {
              if (db) void run(() => deleteGiftBrand(db, brand.id).then(() => undefined));
            }}
          />
        ) : null}
        <Button
          variant="text"
          label="Cancel"
          onPress={() => {
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontSize: 12, lineHeight: 17, fontFamily: fonts.body, color: c.textMuted },
  actions: { gap: 8, marginTop: 4 },
}));

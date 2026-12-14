import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listGiftBrands, type GiftBrand } from '@/data/gift-brands';
import { getGiftCard, saveGiftCard } from '@/data/gift-cards';
import { giftToForm, newGiftForm, parseGiftForm, type GiftForm } from '@/data/gift-form';
import { listPeople, type Person } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { BrandSelect } from '@/forms/brand-select';
import { OwnerPicker } from '@/forms/owner-picker';
import { useDiscardCheck } from '@/lib/use-discard-check';
import { makeStyles } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { Header } from '@/ui/header';
import { Notice } from '@/ui/notice';
import { Pair } from '@/ui/pair';
import { TextField } from '@/ui/text-field';
import { useCheckName } from '@/vault/use-check-name';

export default function GiftEditScreen() {
  const styles = useStyles();
  const { id, ...prefill } = useLocalSearchParams<{
    id?: string;
    brand_id?: string;
    person?: string;
    value?: string;
  }>();
  const { data, db, reload } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [people, brands, gift] = await Promise.all([
          listPeople(db),
          listGiftBrands(db),
          id ? getGiftCard(db, id) : null,
        ]);
        return { people, brands, gift };
      },
      [id],
    ),
  );
  const title = id ? 'Edit gift card' : 'Add gift card';
  if (!data || !db || (id && !data.gift)) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title={title} leave="close" />
      </SafeAreaView>
    );
  }
  return (
    <GiftEditForm
      id={id}
      title={title}
      db={db}
      initial={data.gift ? giftToForm(data.gift) : newGiftForm(prefill, data.people)}
      hadPin={data.gift?.has_pin === 1}
      people={data.people}
      brands={data.brands}
      reload={reload}
    />
  );
}

interface FormProps {
  id: string | undefined;
  title: string;
  db: Db;
  initial: GiftForm;
  hadPin: boolean;
  people: Person[];
  brands: GiftBrand[];
  reload: () => void;
}

function GiftEditForm({ id, title, db, initial, hadPin, people, brands, reload }: FormProps) {
  const check = useCheckName();
  const styles = useStyles();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof GiftForm, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const leave = useDiscardCheck(JSON.stringify(form) !== JSON.stringify(initial), 'gift card');
  const keepPin = hadPin && !form.remove_pin;

  const set =
    <K extends keyof GiftForm>(k: K) =>
    (v: GiftForm[K]) => {
      setForm((f) => ({ ...f, [k]: v }));
      setErrors((e) => ({ ...e, [k]: undefined }));
    };
  const text = (k: 'number' | 'pin' | 'balance' | 'value' | 'expiry' | 'notes') =>
    ({ value: form[k], onChangeText: set(k), error: errors[k] }) as const;

  async function save() {
    const r = parseGiftForm(form, { isNew: !id, hadPin, today: new Date() });
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const saved = await saveGiftCard(db, r.fields, id);
      leave(() => {
        if (id) router.back();
        else router.replace(`/gift/${saved}`);
      });
    } catch (e) {
      setBusy(false);
      setSaveError(
        `Couldn’t save the gift card. Nothing was changed; your details are still here. (${e instanceof Error ? e.message : 'unknown error'})`,
      );
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header title={title} leave="close" />
      <KeyboardForm
        contentContainerStyle={styles.body}
        footer={
          <View style={styles.footer}>
            <Button label="Save gift card" busy={busy} onPress={() => void save()} />
          </View>
        }
      >
        {saveError ? <Notice tone="bad" text={saveError} /> : null}
        <BrandSelect
          brands={brands}
          value={form.brand_id}
          onChange={set('brand_id')}
          onAdded={reload}
          error={errors.brand_id}
        />
        <TextField label="Card number or code" mono maxLength={40} {...text('number')} />
        <View style={styles.pin}>
          <TextField
            label="PIN (optional)"
            mono
            secret
            maxLength={16}
            placeholder={keepPin ? '••••••' : undefined}
            hint={
              keepPin
                ? 'Leave blank to keep the saved PIN.'
                : `Kept secret. Showing it asks for your ${check}.`
            }
            {...text('pin')}
          />
          {keepPin ? (
            <Button
              variant="outline"
              label="Remove saved PIN"
              onPress={() => {
                setForm((f) => ({ ...f, remove_pin: true, pin: '' }));
              }}
            />
          ) : null}
        </View>
        <Pair>
          <TextField label="Balance left (₹)" keyboardType="decimal-pad" {...text('balance')} />
          <TextField label="Original value (₹)" keyboardType="decimal-pad" {...text('value')} />
        </Pair>
        <TextField
          label="Expires on"
          placeholder="26/12/2026"
          hint="Leave empty if it never expires."
          {...text('expiry')}
        />
        <OwnerPicker
          people={people}
          value={form.person_id}
          onChange={set('person_id')}
          onAdded={reload}
        />
        <Notice
          tone="muted"
          text="You’ll get a reminder 30 days and 7 days before it expires. Leave the date empty if it never expires."
        />
        <TextField
          label="Notes (optional)"
          multiline
          autoCapitalize="sentences"
          placeholder="Where it works, how you got it"
          {...text('notes')}
        />
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  pin: { gap: 10 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
}));

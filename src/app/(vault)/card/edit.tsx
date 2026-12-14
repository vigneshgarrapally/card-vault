import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCOUNT_TYPE_LABEL, listAccounts } from '@/data/accounts';
import { resolveBankId } from '@/data/bank-catalog';
import { listBanks } from '@/data/banks';
import {
  cardToForm,
  emptyCardForm,
  formNetwork,
  NOT_IN_VAULT,
  parseCardForm,
  type CardForm,
} from '@/data/card-form';
import { getCard, getCardNotes, listCards, saveCard, type CardKind } from '@/data/cards';
import { PICKABLE_NETWORKS, VARIANTS } from '@/data/networks';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import {
  cardNetwork,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  luhnValid,
  NETWORK_LABEL,
} from '@/data/validation';
import type { Db } from '@/db/types';
import { BankSelect } from '@/forms/bank-select';
import { DayPicker } from '@/forms/day-picker';
import { NfcScanSheet } from '@/forms/nfc-scan-sheet';
import { OwnerPicker } from '@/forms/owner-picker';
import { makeStyles, useTheme } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Header } from '@/ui/header';
import { ContactlessIcon } from '@/ui/icons';
import { Notice } from '@/ui/notice';
import { Pair } from '@/ui/pair';
import { Segmented } from '@/ui/segmented';
import { Select } from '@/ui/select';
import { SwitchRow } from '@/ui/switch-row';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { useDiscardCheck } from '@/lib/use-discard-check';
import { freshCheck } from '@/vault/fresh-check';
import { useCheckName } from '@/vault/use-check-name';

const REMIND = [
  { value: '3', label: '3 days' },
  { value: '7', label: '7 days' },
  { value: 'off', label: 'Off' },
] as const;
const NETWORKS = PICKABLE_NETWORKS.map((n) => ({ value: n, label: NETWORK_LABEL[n] }));

function numberHint(number: string) {
  const digits = digitsOnly(number);
  return luhnValid(digits)
    ? `${NETWORK_LABEL[cardNetwork(digits)]} · number checks out`
    : undefined;
}

export default function CardEditScreen() {
  const styles = useStyles();
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: CardKind }>();
  const { data, db, reload } = useVaultData(
    useCallback(
      async (db: Db) => {
        const [banks, people, accounts, cards, card] = await Promise.all([
          listBanks(db),
          listPeople(db),
          listAccounts(db),
          listCards(db),
          id ? getCard(db, id) : null,
        ]);
        return { banks, people, accounts, cards, card };
      },
      [id],
    ),
  );
  // Notes are secret: a card with notes asks once, on the way in (undefined = not loaded yet).
  const [notes, setNotes] = useState<string | null | undefined>(undefined);
  const needsNotes = Boolean(id && data?.card?.has_notes);
  useEffect(() => {
    if (!db || !id || !needsNotes) return;
    void (async () => {
      if (!(await freshCheck())) {
        router.back();
        return;
      }
      setNotes(await getCardNotes(db, id));
    })();
  }, [db, id, needsNotes]);
  if (!data || !db || (needsNotes && notes === undefined)) {
    return <SafeAreaView style={styles.screen} />;
  }
  return (
    <CardEditForm
      key={id ?? 'new'}
      id={id}
      kind={kind === 'debit' ? 'debit' : 'credit'}
      db={db}
      data={data}
      notes={needsNotes ? (notes ?? null) : null}
      reload={reload}
    />
  );
}

interface FormProps {
  id: string | undefined;
  kind: CardKind;
  db: Db;
  data: {
    banks: Awaited<ReturnType<typeof listBanks>>;
    people: Awaited<ReturnType<typeof listPeople>>;
    accounts: Awaited<ReturnType<typeof listAccounts>>;
    cards: Awaited<ReturnType<typeof listCards>>;
    card: Awaited<ReturnType<typeof getCard>>;
  };
  notes: string | null;
  reload: () => void;
}

function CardEditForm({ id, kind, db, data, notes, reload }: FormProps) {
  const check = useCheckName();
  const colors = useTheme();
  const styles = useStyles();
  const [initial] = useState<CardForm>(() =>
    data.card ? cardToForm(data.card, notes) : emptyCardForm(kind),
  );
  const [form, setForm] = useState(initial);
  const [saveError, setSaveError] = useState<string | null>(null);
  const leave = useDiscardCheck(JSON.stringify(form) !== JSON.stringify(initial), 'card');
  const [errors, setErrors] = useState<Partial<Record<keyof CardForm, string>>>({});
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const hadCvv = data.card?.has_cvv === 1;

  const set =
    <K extends keyof CardForm>(k: K) =>
    (v: CardForm[K]) => {
      setForm((f) => ({ ...f, [k]: v }));
      setErrors((e) => ({ ...e, [k]: undefined }));
    };
  const text = (
    k:
      'name' | 'nickname' | 'number' | 'expiry' | 'name_on_card' | 'cvv' | 'notes' | 'credit_limit',
  ) => ({ value: form[k], onChangeText: set(k), error: errors[k] }) as const;

  async function save() {
    const r = parseCardForm(form, { isNew: !id, hadCvv, today: new Date() });
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const bank_id = await resolveBankId(db, r.fields.bank_id);
      const saved = await saveCard(db, { ...r.fields, bank_id }, id);
      leave(() => {
        if (id) router.back();
        else router.replace(`/card/${saved}`);
      });
    } catch (e) {
      setBusy(false);
      setSaveError(
        `Couldn’t save the card. Nothing was changed; your details are still here. (${e instanceof Error ? e.message : 'unknown error'})`,
      );
    }
  }

  const credit = form.kind === 'credit';
  const bankAccounts = data.accounts.filter((a) => a.bank_id === form.bank_id);
  const primaries = data.cards.filter(
    (c) => c.kind === 'credit' && !c.is_addon && c.bank_id === form.bank_id && c.id !== id,
  );
  const network = formNetwork(form);
  const variants = VARIANTS[network];
  const title = id ? 'Edit card' : credit ? 'Add credit card' : 'Add debit card';

  return (
    <SafeAreaView style={styles.screen}>
      <Header title={title} leave="close" />
      <KeyboardForm
        contentContainerStyle={styles.body}
        footer={
          <View style={styles.footer}>
            <Button label="Save card" busy={busy} onPress={() => void save()} />
          </View>
        }
      >
        {saveError ? <Notice tone="bad" text={saveError} /> : null}
        {id ? null : (
          <Button
            variant="outline"
            label="Tap card to fill"
            icon={<ContactlessIcon color={colors.text} />}
            onPress={() => {
              setScanning(true);
            }}
          />
        )}
        {scanned ? <Notice text="Card read. Check the details, then fill in the rest." /> : null}
        <TextField
          label="Card number"
          mono
          keyboardType="number-pad"
          maxLength={23}
          hint={numberHint(form.number)}
          {...text('number')}
        />
        <Pair>
          <BankSelect
            banks={data.banks}
            value={form.bank_id}
            onChange={(b) => {
              set('bank_id')(b);
              setForm((f) => ({
                ...f,
                linked_account_id: null,
                primary_card_id: f.primary_card_id === NOT_IN_VAULT ? NOT_IN_VAULT : null,
              }));
            }}
            onAdded={reload}
            error={errors.bank_id}
          />
          <TextField
            label="Card name"
            autoCapitalize="words"
            placeholder="e.g. Infinia"
            {...text('name')}
          />
        </Pair>
        <Pair>
          <Select
            label="Network"
            value={network}
            options={NETWORKS}
            onChange={(n) => {
              setForm((f) => ({ ...f, network: n, variant: null }));
            }}
          />
          {variants.length ? (
            <Select
              label="Variant"
              value={form.variant}
              placeholder="Not set"
              options={[
                { value: null, label: 'Not set' },
                ...variants.map((v) => ({ value: v, label: v })),
              ]}
              onChange={set('variant')}
            />
          ) : (
            <View style={styles.flex} />
          )}
        </Pair>
        <Pair>
          <TextField
            label="Expiry"
            mono
            keyboardType="number-pad"
            placeholder="MM/YY"
            maxLength={7}
            {...text('expiry')}
          />
          <TextField label="Name on card" autoCapitalize="characters" {...text('name_on_card')} />
        </Pair>
        <TextField
          label="Nickname (optional)"
          autoCapitalize="sentences"
          placeholder="e.g. Travel card"
          {...text('nickname')}
        />
        <OwnerPicker
          people={data.people}
          value={form.person_id}
          onChange={set('person_id')}
          onAdded={reload}
        />
        <View style={styles.cvvBox}>
          <TextField
            label="CVV (optional)"
            secret
            mono
            keyboardType="number-pad"
            maxLength={4}
            placeholder={hadCvv && !form.remove_cvv ? '•••' : undefined}
            hint={
              hadCvv && !form.remove_cvv
                ? 'Leave blank to keep the saved CVV.'
                : `Blank means not saved. Viewing it always asks for your ${check}.`
            }
            {...text('cvv')}
          />
          {hadCvv && !form.remove_cvv ? (
            <Button
              variant="outline"
              label="Remove saved CVV"
              onPress={() => {
                setForm((f) => ({ ...f, remove_cvv: true, cvv: '' }));
              }}
            />
          ) : null}
        </View>
        {credit ? (
          <View style={styles.dashed}>
            <Text style={styles.boxTitle}>Credit card only</Text>
            <Segmented
              label="Card role"
              value={form.is_addon ? 'addon' : 'primary'}
              options={[
                { value: 'primary', label: 'Primary' },
                { value: 'addon', label: 'Add-on' },
              ]}
              onChange={(v) => {
                setForm((f) => ({ ...f, is_addon: v === 'addon' }));
              }}
            />
            {form.is_addon ? (
              <>
                <Select
                  label="Primary card"
                  value={form.primary_card_id}
                  placeholder={form.bank_id ? 'Choose' : 'Pick the bank first'}
                  error={errors.primary_card_id}
                  options={[
                    ...primaries.map((c) => ({ value: c.id, label: `${c.name} ••${c.last4}` })),
                    { value: NOT_IN_VAULT, label: 'Not in the vault' },
                  ]}
                  onChange={set('primary_card_id')}
                />
                <Text style={styles.note}>
                  {form.primary_card_id === NOT_IN_VAULT
                    ? 'No bill here: no due date, limit or reminders. Pick the primary later to link it.'
                    : 'An add-on uses its primary card’s bill, limit and reminder.'}
                </Text>
              </>
            ) : (
              <>
                <Pair>
                  <DayPicker
                    label="Statement day"
                    value={form.statement_day}
                    onChange={set('statement_day')}
                  />
                  <DayPicker label="Due day" value={form.due_day} onChange={set('due_day')} />
                </Pair>
                <TextField
                  label="Credit limit"
                  keyboardType="numeric"
                  placeholder="₹"
                  {...text('credit_limit')}
                />
                <Text style={styles.fieldLabel}>Remind me before the due day</Text>
                <Segmented
                  label="Remind me before the due day"
                  value={
                    form.remind_days_before === null
                      ? 'off'
                      : form.remind_days_before === 7
                        ? '7'
                        : '3'
                  }
                  options={REMIND}
                  onChange={(v) => {
                    set('remind_days_before')(v === 'off' ? null : Number(v));
                  }}
                />
                <View style={styles.switchBox}>
                  <SwitchRow
                    last
                    label="Track bill payments"
                    hint="Mark each bill paid on the card. Turn off for cards someone else pays; the due date still shows."
                    value={form.track_bill_paid}
                    onChange={set('track_bill_paid')}
                  />
                </View>
              </>
            )}
          </View>
        ) : (
          <View style={styles.dashed}>
            <Text style={styles.boxTitle}>Debit card only</Text>
            <Select
              label="Linked account"
              value={form.linked_account_id}
              placeholder={form.bank_id ? 'None' : 'Pick the bank first'}
              options={[
                { value: null, label: 'None' },
                ...bankAccounts.map((a) => ({
                  value: a.id,
                  label: `${ACCOUNT_TYPE_LABEL[a.type]} ••${a.last4}`,
                })),
              ]}
              onChange={set('linked_account_id')}
              addLabel="+ Add an account"
              onAdd={() => {
                router.push(
                  form.bank_id && !form.bank_id.startsWith('catalog:')
                    ? `/account/edit?bank=${form.bank_id}&return=1`
                    : '/account/edit?return=1',
                );
              }}
            />
          </View>
        )}
        <TextField
          label="Notes (optional)"
          multiline
          autoCapitalize="sentences"
          placeholder="e.g. Add-on cards, offers, things to avoid"
          {...text('notes')}
        />
        {scanning ? (
          <NfcScanSheet
            onClose={() => {
              setScanning(false);
            }}
            onRead={(c) => {
              setScanning(false);
              setScanned(true);
              setForm((f) => ({
                ...f,
                number: formatCardNumber(c.number),
                expiry: formatExpiry(c.expiry_month, c.expiry_year),
                name_on_card: c.name ?? f.name_on_card,
              }));
              setErrors((e) => ({ ...e, number: undefined, expiry: undefined }));
            }}
          />
        ) : null}
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  cvvBox: { gap: 10 },
  flex: { flex: 1 },
  fieldLabel: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  note: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  dashed: {
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.borderDashed,
  },
  switchBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 16,
  },
  boxTitle: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
}));

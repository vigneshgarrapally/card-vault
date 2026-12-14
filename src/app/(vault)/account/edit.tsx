import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  emptyAccountForm,
  parseAccountForm,
  withCustomerId,
  withOwner,
  type AccountForm,
} from '@/data/account-form';
import {
  ACCOUNT_TYPE_LABEL,
  customerIdAt,
  getAccount,
  getAccountSecrets,
  lastSelfHolderName,
  saveAccount,
  type Account,
  type AccountType,
} from '@/data/accounts';
import { resolveBankId } from '@/data/bank-catalog';
import { listBanks } from '@/data/banks';
import { listPeople } from '@/data/people';
import { useVaultData } from '@/data/use-vault-data';
import type { Db } from '@/db/types';
import { BankSelect } from '@/forms/bank-select';
import { OwnerPicker } from '@/forms/owner-picker';
import { makeStyles } from '@/ui/appearance';
import { KeyboardForm } from '@/ui/keyboard-form';
import { Button } from '@/ui/button';
import { useDiscardCheck } from '@/lib/use-discard-check';
import { Header } from '@/ui/header';
import { Notice } from '@/ui/notice';
import { Pair } from '@/ui/pair';
import { Select } from '@/ui/select';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';
import { freshCheck } from '@/vault/fresh-check';
import { useCheckName } from '@/vault/use-check-name';

type Secrets = Awaited<ReturnType<typeof getAccountSecrets>>;

const TYPES = (Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => ({
  value: t,
  label: ACCOUNT_TYPE_LABEL[t],
}));

const toForm = (a: Account, s: NonNullable<Secrets>): AccountForm => ({
  bank_id: a.bank_id,
  person_id: a.person_id,
  holder_name: a.holder_name ?? '',
  type: a.type,
  number: s.number,
  customer_id: s.customer_id ?? '',
  ifsc: a.ifsc ?? '',
  upi_id: a.upi_id ?? '',
  branch: a.branch ?? '',
  nominee: a.nominee ?? '',
  notes: s.notes ?? '',
});

export default function AccountEditScreen() {
  const styles = useStyles();
  const {
    id,
    bank,
    return: back,
  } = useLocalSearchParams<{
    id?: string;
    bank?: string;
    return?: string;
  }>();
  const { data, db, reload } = useVaultData(
    useCallback(async (db: Db) => {
      const [banks, people, holderName] = await Promise.all([
        listBanks(db),
        listPeople(db),
        lastSelfHolderName(db),
      ]);
      return { banks, people, holderName };
    }, []),
  );
  const [loaded, setLoaded] = useState<AccountForm | null>(null);
  // A new account starts as Self's, so it starts with Self's last holder name.
  const initial: AccountForm | null = id
    ? loaded
    : data
      ? { ...emptyAccountForm(), bank_id: bank ?? '', holder_name: data.holderName ?? '' }
      : null;

  // Editing shows the secret number and notes: ask once, on the way in.
  useEffect(() => {
    if (!id || !db) return;
    void (async () => {
      const account = await getAccount(db, id);
      if (!account || !(await freshCheck())) {
        router.back();
        return;
      }
      const secrets = await getAccountSecrets(db, id);
      if (secrets) setLoaded(toForm(account, secrets));
    })();
  }, [id, db]);

  if (!data || !db || !initial) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title={id ? 'Edit account' : 'Add account'} leave="close" />
      </SafeAreaView>
    );
  }
  return (
    <AccountEditForm
      id={id}
      back={back === '1'}
      db={db}
      initial={initial}
      {...data}
      reload={reload}
    />
  );
}

interface FormProps {
  id: string | undefined;
  /** Opened from another form: go back to it after saving. */
  back: boolean;
  db: Db;
  initial: AccountForm;
  banks: Awaited<ReturnType<typeof listBanks>>;
  people: Awaited<ReturnType<typeof listPeople>>;
  /** Self's last holder name, suggested on Self's accounts. */
  holderName: string | null;
  reload: () => void;
}

function AccountEditForm({ id, back, db, initial, banks, people, holderName, reload }: FormProps) {
  const check = useCheckName();
  const styles = useStyles();
  const [form, setForm] = useState(initial);
  const [saveError, setSaveError] = useState<string | null>(null);
  const leave = useDiscardCheck(JSON.stringify(form) !== JSON.stringify(initial), 'account');
  const [errors, setErrors] = useState<Partial<Record<keyof AccountForm, string>>>({});
  const [busy, setBusy] = useState(false);
  // New account: pre-fill the customer ID this person already has at this bank (masked).
  const [suggestedId, setSuggestedId] = useState<string | null>(null);
  const lastSuggestion = useRef<string | null>(null);
  const { bank_id, person_id } = form;
  useEffect(() => {
    if (id) return;
    void customerIdAt(db, bank_id, person_id).then((next) => {
      const prev = lastSuggestion.current;
      lastSuggestion.current = next;
      setSuggestedId(next);
      setForm((f) => withCustomerId(f, prev, next));
    });
  }, [id, db, bank_id, person_id]);
  const masked = suggestedId !== null && form.customer_id === suggestedId;

  const set =
    <K extends keyof AccountForm>(k: K) =>
    (v: AccountForm[K]) => {
      setForm((f) => ({ ...f, [k]: v }));
      setErrors((e) => ({ ...e, [k]: undefined }));
    };
  const text = (
    k:
      'holder_name' | 'number' | 'customer_id' | 'ifsc' | 'upi_id' | 'branch' | 'nominee' | 'notes',
  ) => ({ value: form[k], onChangeText: set(k), error: errors[k] }) as const;

  async function save() {
    const r = parseAccountForm(form);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const bank_id = await resolveBankId(db, r.fields.bank_id);
      const saved = await saveAccount(db, { ...r.fields, bank_id }, id);
      leave(() => {
        if (id || back) router.back();
        else router.replace(`/account/${saved}`);
      });
    } catch (e) {
      setBusy(false);
      setSaveError(
        `Couldn’t save the account. Nothing was changed; your details are still here. (${e instanceof Error ? e.message : 'unknown error'})`,
      );
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header title={id ? 'Edit account' : 'Add account'} leave="close" />
      <KeyboardForm
        contentContainerStyle={styles.body}
        footer={
          <View style={styles.footer}>
            <Button label="Save account" busy={busy} onPress={() => void save()} />
          </View>
        }
      >
        {saveError ? <Notice tone="bad" text={saveError} /> : null}
        <Pair>
          <BankSelect
            banks={banks}
            value={form.bank_id}
            onChange={set('bank_id')}
            onAdded={reload}
            error={errors.bank_id}
          />
          <Select label="Type" value={form.type} options={TYPES} onChange={set('type')} />
        </Pair>
        <TextField
          label="Account holder name"
          autoCapitalize="words"
          hint="Full name as per bank records"
          {...text('holder_name')}
        />
        <TextField
          label="Account number"
          mono
          keyboardType="number-pad"
          maxLength={30}
          hint={`Kept secret. Showing or copying it asks for your ${check}.`}
          {...text('number')}
        />
        <TextField
          label="Customer ID (optional)"
          mono
          secret={masked}
          maxLength={30}
          hint={
            masked
              ? 'Filled in from their other account at this bank. Kept secret.'
              : `Kept secret. Showing or copying it asks for your ${check}.`
          }
          {...text('customer_id')}
        />
        <Pair>
          <TextField
            label="IFSC"
            mono
            autoCapitalize="characters"
            placeholder="HDFC0XXXXXX"
            maxLength={11}
            {...text('ifsc')}
          />
          <TextField
            label="UPI ID"
            placeholder="name@bank"
            keyboardType="email-address"
            {...text('upi_id')}
          />
        </Pair>
        <Pair>
          <TextField
            label="Branch"
            autoCapitalize="words"
            placeholder="Branch name"
            {...text('branch')}
          />
          <TextField
            label="Nominee"
            autoCapitalize="words"
            placeholder="e.g. Spouse"
            {...text('nominee')}
          />
        </Pair>
        <OwnerPicker
          people={people}
          value={form.person_id}
          onChange={(p) => {
            setForm((f) => withOwner(f, p, holderName));
          }}
          onAdded={reload}
        />
        <View style={styles.notes}>
          <TextField
            label="Notes (optional)"
            multiline
            autoCapitalize="sentences"
            placeholder="Anything you want to keep with this account"
            {...text('notes')}
          />
          <Text style={styles.hint}>
            Hidden on the account screen until you use your {check}.
          </Text>
        </View>
      </KeyboardForm>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 18 },
  notes: { gap: 8 },
  hint: {
    marginHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: c.textMuted,
  },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
}));

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { parseBankForm, type BankForm } from '@/data/bank-form';
import { addBank } from '@/data/bank-catalog';
import { listBanks, saveBank } from '@/data/banks';
import { Button } from '@/ui/button';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';
import { useSession } from '@/vault/session';

interface Props {
  /** null: new bank; a string: edit that bank. */
  bankId: string | null;
  /** New bank: start with this name (typed into the bank search). */
  initialName?: string;
  /** Gets the saved bank's id, or nothing when cancelled. */
  onClose: (savedId?: string) => void;
}

const EMPTY: BankForm = { name: '', helpline: '' };

/** Mount it only while open. */
export function BankSheet({ bankId, initialName = '', onClose }: Props) {
  const db = useSession((s) => s.db);
  const [form, setForm] = useState<BankForm>({ ...EMPTY, name: initialName });
  const [errors, setErrors] = useState<Partial<Record<keyof BankForm, string>>>({});
  const editing = typeof bankId === 'string';
  const [builtin, setBuiltin] = useState(false);

  useEffect(() => {
    if (!db || typeof bankId !== 'string') return;
    void (async () => {
      const bank = (await listBanks(db)).find((b) => b.id === bankId);
      if (!bank) return;
      setForm({ name: bank.name, helpline: bank.helpline ?? '' });
      setBuiltin(bank.builtin === 1);
    })();
  }, [db, bankId]);

  const set = (k: keyof BankForm) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
  };

  async function save() {
    if (!db) return;
    const r = parseBankForm(form);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    onClose(await (editing ? saveBank(db, r.fields, bankId) : addBank(db, r.fields)));
  }

  return (
    <Sheet
      visible
      title={editing ? 'Edit bank' : 'New bank'}
      onClose={() => {
        onClose();
      }}
    >
      <TextField
        label="Bank name"
        value={form.name}
        onChangeText={set('name')}
        autoCapitalize="words"
        placeholder="e.g. HDFC Bank"
        editable={!builtin}
        hint={builtin ? 'A built-in bank: its name can’t be changed.' : undefined}
        error={errors.name}
      />
      <TextField
        label="Helpline (optional)"
        value={form.helpline}
        onChangeText={set('helpline')}
        keyboardType="phone-pad"
        placeholder="e.g. 1800 202 6161"
        error={errors.helpline}
      />
      <View style={styles.actions}>
        <Button label="Save bank" onPress={() => void save()} />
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

const styles = StyleSheet.create({
  actions: { gap: 8, marginTop: 4 },
});

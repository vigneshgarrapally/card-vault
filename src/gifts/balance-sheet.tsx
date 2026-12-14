import { useState } from 'react';

import { parseBalance } from '@/data/gift-form';
import { Button } from '@/ui/button';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';

interface Props {
  /** The balance now, in paise. */
  balance: number;
  onSave: (paise: number) => Promise<void>;
  onClose: () => void;
}

/** "Update balance": type what's left on the gift card. */
export function BalanceSheet({ balance, onSave, onClose }: Props) {
  const [text, setText] = useState(String(balance / 100));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const r = parseBalance(text);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setBusy(true);
    await onSave(r.paise);
    onClose();
  }

  return (
    <Sheet visible title="Update balance" onClose={onClose}>
      <TextField
        label="Balance left (₹)"
        keyboardType="decimal-pad"
        autoFocus
        value={text}
        onChangeText={(t) => {
          setText(t);
          setError(null);
        }}
        error={error}
      />
      <Button label="Save balance" busy={busy} onPress={() => void save()} />
      <Button variant="text" label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

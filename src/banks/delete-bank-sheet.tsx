import { useState } from 'react';
import { Text } from 'react-native';

import type { BankItem } from '@/data/bank-items';
import { deleteBankForever } from '@/data/delete-forever';
import { plural } from '@/data/wallet';
import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { ItemListSheet } from '@/ui/item-list-sheet';
import { fonts } from '@/ui/theme';
import { useSession } from '@/vault/session';

interface Props {
  bank: { id: string; name: string };
  /** Everything in the bank, archived included. */
  items: BankItem[];
  onClose: () => void;
  onDeleted: () => void;
}

/** "Still in use" while anything active uses the bank; else "Delete forever?" with what goes. */
export function DeleteBankSheet({ bank, items, onClose, onDeleted }: Props) {
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = items.filter((i) => !i.archived);

  if (active.length) {
    return (
      <ItemListSheet
        title={`${bank.name} is still in use`}
        message="Archive these, or move them to another bank, first. Then you can delete it."
        items={active}
        onClose={onClose}
      >
        <Button label="OK" onPress={onClose} />
      </ItemListSheet>
    );
  }

  async function remove() {
    const { db, dek } = useSession.getState();
    if (!db || !dek) return;
    setBusy(true);
    try {
      await deleteBankForever(db, dek, bank.id);
      onDeleted();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ItemListSheet
      title={`Delete ${bank.name} forever?`}
      message={
        items.length
          ? `Its ${plural(items.length, 'archived item')} ${items.length === 1 ? 'is' : 'are'} deleted with it:`
          : undefined
      }
      items={items}
      note="This can’t be undone. A copy of your vault is saved on this phone first, and backups you exported still have them."
      onClose={onClose}
    >
      {failed ? (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          Nothing was deleted. Try again.
        </Text>
      ) : null}
      <Button variant="danger" label="Delete forever" busy={busy} onPress={() => void remove()} />
      <Button variant="text" label="Cancel" onPress={onClose} />
    </ItemListSheet>
  );
}

const useStyles = makeStyles((c) => ({
  problem: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: c.danger },
}));

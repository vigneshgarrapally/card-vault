import type { Buffer } from 'react-native-quick-crypto';

import { writeLocalCopy } from '@/backup/backup-files';
import type { Db } from '@/db/types';

import { listBankItems } from './bank-items';
import { InUseError } from './store';

// Every hard delete writes a local copy first (it throws, and nothing is deleted, if it can't),
// then deletes in one transaction. Only archived cards, accounts and gift cards are ever deleted.

/** Cards linked to the archived accounts that `where` picks lose the link (debit → account). */
const unlinkAccounts = (db: Db, where: string, id: string) =>
  db.runAsync(
    `UPDATE cards SET linked_account_id = NULL, updated_at = ?
     WHERE linked_account_id IN (SELECT id FROM accounts WHERE ${where} AND archived_at IS NOT NULL)`,
    new Date().toISOString(),
    id,
  );

/** A custom bank and its archived items. Throws InUseError while anything active uses it. */
export async function deleteBankForever(db: Db, dek: Buffer, bankId: string): Promise<void> {
  const bank = await db.getFirstAsync<{ builtin: number }>(
    'SELECT builtin FROM banks WHERE id = ?',
    bankId,
  );
  if (bank?.builtin) throw new Error('Built-in banks can’t be deleted.');
  if ((await listBankItems(db, bankId)).some((i) => !i.archived)) {
    throw new InUseError('Archive these, or move them to another bank, first.');
  }
  await writeLocalCopy(db, dek);
  await db.withTransactionAsync(async () => {
    await unlinkAccounts(db, 'bank_id = ?', bankId);
    // Add-ons are in their primary's bank, so a primary and its add-ons go in this one statement.
    await db.runAsync('DELETE FROM cards WHERE bank_id = ? AND archived_at IS NOT NULL', bankId);
    await db.runAsync('DELETE FROM accounts WHERE bank_id = ? AND archived_at IS NOT NULL', bankId);
    await db.runAsync('DELETE FROM banks WHERE id = ?', bankId);
  });
}

/** An archived card. Throws InUseError while add-on cards (archived too) share its bill. */
export async function deleteCardForever(db: Db, dek: Buffer, id: string): Promise<void> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM cards WHERE primary_card_id = ?',
    id,
  );
  if (row?.n) throw new InUseError('Delete its add-on cards first: they share this card’s bill.');
  await writeLocalCopy(db, dek);
  await db.runAsync('DELETE FROM cards WHERE id = ? AND archived_at IS NOT NULL', id);
}

/** An archived account; debit cards linked to it keep going without the link. */
export async function deleteAccountForever(db: Db, dek: Buffer, id: string): Promise<void> {
  await writeLocalCopy(db, dek);
  await db.withTransactionAsync(async () => {
    await unlinkAccounts(db, 'id = ?', id);
    await db.runAsync('DELETE FROM accounts WHERE id = ? AND archived_at IS NOT NULL', id);
  });
}

/** An archived (used up) gift card. */
export async function deleteGiftCardForever(db: Db, dek: Buffer, id: string): Promise<void> {
  await writeLocalCopy(db, dek);
  await db.runAsync('DELETE FROM gift_cards WHERE id = ? AND archived_at IS NOT NULL', id);
}

import { randomUUID } from 'react-native-quick-crypto';

import type { Db } from '@/db/types';

/** One bill marked paid: the card, its due date (YYYY-MM-DD) and when it was marked (ISO). */
export interface BillPayment {
  card_id: string;
  due_date: string;
  marked_at: string;
}

/** Mark the bill due on `dueIso` paid, or (paid = false, Undo) remove that mark. */
export async function setBillPaid(db: Db, cardId: string, dueIso: string, paid: boolean) {
  if (!paid) {
    await db.runAsync(
      'DELETE FROM bill_payments WHERE card_id = ? AND due_date = ?',
      cardId,
      dueIso,
    );
    return;
  }
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO bill_payments (id, card_id, due_date, marked_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (card_id, due_date) DO NOTHING`,
    randomUUID(),
    cardId,
    dueIso,
    now,
    now,
    now,
  );
}

/** Marked bills, oldest due date first: one card's, or every card's. */
export const listBillPayments = (db: Db, cardId?: string) =>
  cardId
    ? db.getAllAsync<BillPayment>(
        'SELECT card_id, due_date, marked_at FROM bill_payments WHERE card_id = ? ORDER BY due_date',
        cardId,
      )
    : db.getAllAsync<BillPayment>(
        'SELECT card_id, due_date, marked_at FROM bill_payments ORDER BY due_date',
      );

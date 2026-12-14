import { isoDate } from './dates';

export interface BillTracking {
  track_bill_paid: number;
  /** Every due date marked paid (YYYY-MM-DD, comma-separated), from bill_payments; null = none. */
  paid_dues: string | null;
}

/** SQL for a card's `paid_dues`, where `cardId` is the card's id column (e.g. `c.id`). */
export const paidDuesSql = (cardId: string) =>
  `(SELECT group_concat(due_date) FROM bill_payments b WHERE b.card_id = ${cardId}) AS paid_dues`;

/** The bill due on `due` is paid when tracking is on and that due date was marked paid. */
export const isBillPaid = (c: BillTracking, due: Date) =>
  c.track_bill_paid === 1 && (c.paid_dues?.split(',').includes(isoDate(due)) ?? false);

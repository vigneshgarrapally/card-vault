import { isBillPaid } from '@/data/bill';
import { isoDate, nextDueDate } from '@/data/dates';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const tracked = (paid_dues: string | null) => ({ track_bill_paid: 1, paid_dues });

test('isoDate is the local calendar date, zero-padded', () => {
  expect(isoDate(d(2027, 2, 3))).toBe('2027-02-03');
  expect(isoDate(new Date(2026, 11, 18, 23, 59))).toBe('2026-12-18');
});

test('paid when the current due date is the one marked paid', () => {
  const due = nextDueDate(18, d(2026, 12, 12));
  expect(isBillPaid(tracked('2026-12-18'), due)).toBe(true);
  expect(isBillPaid(tracked(null), due)).toBe(false);
  expect(isBillPaid(tracked('2026-11-18'), due)).toBe(false); // last month's payment
  expect(isBillPaid(tracked('2026-11-18,2026-12-18'), due)).toBe(true); // every marked bill counts
});

test('after the due date passes, the next bill is unpaid again', () => {
  const due = nextDueDate(18, d(2026, 12, 19));
  expect(isoDate(due)).toBe('2027-01-18');
  expect(isBillPaid(tracked('2026-12-18'), due)).toBe(false);
});

test('month ends: the 31st in a 30-day month and February', () => {
  expect(isBillPaid(tracked('2027-04-30'), nextDueDate(31, d(2027, 4, 2)))).toBe(true);
  expect(isBillPaid(tracked('2027-02-28'), nextDueDate(30, d(2027, 2, 1)))).toBe(true);
  expect(isBillPaid(tracked('2028-02-29'), nextDueDate(31, d(2028, 2, 1)))).toBe(true);
});

test('statement day after the due day: the bill is still the next due date', () => {
  // Statement on the 28th, due on the 18th: on 20 Dec the open bill is due 18 Jan.
  expect(isBillPaid(tracked('2027-01-18'), nextDueDate(18, d(2026, 12, 20)))).toBe(true);
});

test('with tracking off, nothing counts as paid', () => {
  expect(isBillPaid({ track_bill_paid: 0, paid_dues: '2026-12-18' }, d(2026, 12, 18))).toBe(false);
});

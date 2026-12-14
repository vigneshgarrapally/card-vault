import { cycleBills, paymentHistory, trackingSince } from '@/data/bill-status';
import { isoDate } from '@/data/dates';

const d = (s: string) => new Date(`${s}T00:00:00`);
const mark = (due_date: string, markedDay = due_date) => ({
  due_date,
  marked_at: new Date(`${markedDay}T12:00:00`).toISOString(),
});
const LONG_AGO = d('2020-01-01');
const view = (bills: ReturnType<typeof cycleBills>) =>
  bills.map((b) => [isoDate(b.due), b.status, b.days]);

describe('trackingSince', () => {
  test('the earlier of the day the card was added and its first marked due date', () => {
    const added = new Date('2026-06-10T08:00:00').toISOString();
    expect(trackingSince(added, null)).toEqual(d('2026-06-10'));
    expect(trackingSince(added, '2026-03-18')).toEqual(d('2026-03-18'));
    expect(trackingSince(added, '2026-07-18')).toEqual(d('2026-06-10'));
  });
});

describe('this cycle', () => {
  test('due later this month: upcoming, or due soon within 7 days (today counts)', () => {
    expect(view(cycleBills(22, [], LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-11-22', 'overdue', -21],
      ['2026-12-22', 'upcoming', 9],
    ]);
    const marked = [mark('2026-11-22')];
    expect(view(cycleBills(22, marked, LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-12-22', 'upcoming', 9],
    ]);
    expect(view(cycleBills(15, [mark('2026-11-15')], LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-12-15', 'dueSoon', 2],
    ]);
    expect(view(cycleBills(13, [mark('2026-11-13')], LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-12-13', 'dueSoon', 0],
    ]);
  });

  test('paid early: paid, with when it was marked', () => {
    const [bill] = cycleBills(
      18,
      [mark('2026-11-18'), mark('2026-12-18', '2026-12-10')],
      LONG_AGO,
      d('2026-12-13'),
    );
    expect(bill?.status).toBe('paid');
    expect(bill?.markedAt && isoDate(bill.markedAt)).toBe('2026-12-10');
  });

  test('due date passed and not marked: overdue, and it stays overdue next month', () => {
    expect(view(cycleBills(5, [mark('2026-11-05')], LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-12-05', 'overdue', -8],
    ]);
    // On 2 Jan the 5 Dec bill is still overdue beside January's.
    expect(view(cycleBills(5, [mark('2026-11-05')], LONG_AGO, d('2027-01-02')))).toEqual([
      ['2026-12-05', 'overdue', -28],
      ['2027-01-05', 'dueSoon', 3],
    ]);
  });

  test('passed and paid this month: paid; next month’s bill joins only when due within 7 days', () => {
    const marks = [mark('2026-11-09'), mark('2026-12-09', '2026-12-08')];
    expect(view(cycleBills(9, marks, LONG_AGO, d('2026-12-13')))).toEqual([
      ['2026-12-09', 'paid', -4],
    ]);
    expect(
      view(cycleBills(2, [mark('2026-11-02'), mark('2026-12-02')], LONG_AGO, d('2026-12-28'))),
    ).toEqual([
      ['2026-12-02', 'paid', -26],
      ['2027-01-02', 'dueSoon', 5],
    ]);
  });

  test('bills before tracking started are never overdue; the next one shows instead', () => {
    const since = d('2026-12-13'); // added today, due on the 5th
    expect(view(cycleBills(5, [], since, d('2026-12-13')))).toEqual([
      ['2027-01-05', 'upcoming', 23],
    ]);
  });

  test('month ends: the 31st in a 30-day month and February', () => {
    expect(view(cycleBills(31, [mark('2027-03-31')], LONG_AGO, d('2027-04-25')))).toEqual([
      ['2027-04-30', 'dueSoon', 5],
    ]);
    expect(view(cycleBills(30, [mark('2027-01-30')], LONG_AGO, d('2027-02-27')))).toEqual([
      ['2027-02-28', 'dueSoon', 1],
    ]);
  });
});

describe('payment history', () => {
  const since = d('2025-03-01');
  const today = d('2026-12-13');
  const marks = [
    mark('2025-03-18', '2025-03-15'),
    mark('2026-10-18', '2026-10-21'),
    mark('2026-11-18', '2026-11-18'),
  ];
  const h = paymentHistory(18, marks, since, today);
  const cell = (year: number, month: number) =>
    h.years.find((y) => y.year === year)?.cells[month - 1];

  test('years from 12 months back to this one, oldest first, 12 cells each', () => {
    expect(h.years.map((y) => [y.year, y.cells.length])).toEqual([
      [2025, 12],
      [2026, 12],
    ]);
  });

  test('each cell’s status', () => {
    expect(cell(2025, 1)?.status).toBe('before');
    expect(cell(2025, 3)).toMatchObject({ status: 'onTime', daysLate: 0 });
    expect(cell(2025, 4)?.status).toBe('notMarked');
    expect(cell(2026, 10)).toMatchObject({ status: 'late', daysLate: 3 });
    expect(cell(2026, 11)).toMatchObject({ status: 'onTime', daysLate: 0 });
    expect(cell(2026, 12)?.status).toBe('due');
    expect(isoDate(cell(2026, 10)?.due ?? new Date(0))).toBe('2026-10-18');
  });

  test('the summary counts the last 12 months only', () => {
    // Jan–Sep 2026 not marked (9), Oct late; Apr–Dec 2025 fall outside or before.
    expect(h.late).toBe(1);
    expect(h.notMarked).toBe(9);
  });

  test('a month after the open bill is not due yet', () => {
    const jan = paymentHistory(5, [], d('2026-12-01'), d('2026-12-13'));
    // 5 Dec passed unmarked; the open bill is 5 Jan (next year, not shown).
    expect(jan.years.at(-1)?.cells[11]?.status).toBe('notMarked');
    const early = paymentHistory(28, [], d('2026-01-01'), d('2026-06-10'));
    expect(
      early.years
        .at(-1)
        ?.cells.slice(5, 8)
        .map((c) => c.status),
    ).toEqual(['due', 'future', 'future']);
  });
});

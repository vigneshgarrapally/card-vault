import { paymentHistory } from '@/data/bill-status';
import { cellDetail, cellLabel, historySummary } from '@/data/history-text';

const d = (s: string) => new Date(`${s}T00:00:00`);
const mark = (due_date: string, day: string) => ({
  due_date,
  marked_at: new Date(`${day}T12:00:00`).toISOString(),
});
const since = d('2025-03-01');
const h = paymentHistory(
  18,
  [
    mark('2025-03-18', '2025-03-15'),
    mark('2026-10-18', '2026-10-21'),
    mark('2026-11-18', '2026-11-15'),
  ],
  since,
  d('2026-12-13'),
);
const cell = (year: number, month: number) => {
  const c = h.years.find((y) => y.year === year)?.cells[month - 1];
  if (!c) throw new Error('no cell');
  return c;
};

test('each cell is labelled in words', () => {
  expect(cellLabel(cell(2025, 1))).toBe('January 2025, before tracking started');
  expect(cellLabel(cell(2025, 3))).toBe('March 2025, paid on time, marked 15 Mar');
  expect(cellLabel(cell(2026, 9))).toBe('September 2026, not marked. The due date passed');
  expect(cellLabel(cell(2026, 10))).toBe('October 2026, paid late, marked 21 Oct');
  expect(cellLabel(cell(2026, 12))).toBe('December 2026, due 18 Dec, not marked yet');
  const later = paymentHistory(28, [], d('2026-01-01'), d('2026-06-10'));
  expect(cellLabel(later.years[1]?.cells[7] ?? cell(2025, 1))).toBe('August 2026, not due yet');
});

test('the line under the grid for a tapped cell', () => {
  expect(cellDetail(cell(2026, 10))).toEqual({
    title: 'October 2026 · Paid late',
    sub: 'Due 18 Oct · marked paid 21 Oct · 3 days late',
  });
  expect(cellDetail(cell(2026, 11)).sub).toBe('Due 18 Nov · marked paid 15 Nov');
  expect(cellDetail(cell(2026, 9))).toEqual({
    title: 'September 2026 · Not marked',
    sub: 'Due 18 Sep · never marked paid',
  });
  expect(cellDetail(cell(2026, 12)).title).toBe('December 2026 · Due');
  expect(cellDetail(cell(2025, 1)).sub).toBe('Due 18 Jan · before tracking started');
});

test('summary: counts in the last 12 months and when tracking started', () => {
  expect(historySummary(h, since)).toEqual({
    clean: false,
    title: '1 paid late, 9 not marked',
    sub: 'In the last 12 months · tracking since Mar 2025',
  });
  const clean = paymentHistory(18, [], d('2026-12-01'), d('2026-12-13'));
  expect(historySummary(clean, d('2026-12-01'))).toMatchObject({
    clean: true,
    title: 'No late payments',
  });
  const late = { ...clean, late: 2 };
  expect(historySummary(late, d('2026-12-01')).title).toBe('2 paid late');
});

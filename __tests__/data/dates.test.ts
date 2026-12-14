import { daysBetween, formatDayMonth, nextDueDate, ordinal } from '@/data/dates';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

describe('nextDueDate', () => {
  test('later this month', () => {
    expect(nextDueDate(18, d(2026, 12, 5))).toEqual(d(2026, 12, 18));
  });
  test('today counts as due', () => {
    expect(nextDueDate(5, d(2026, 12, 5))).toEqual(d(2026, 12, 5));
  });
  test('already passed rolls to next month, across the year end', () => {
    expect(nextDueDate(2, d(2026, 12, 5))).toEqual(d(2027, 1, 2));
  });
  test('31st in a 30-day month is the 30th', () => {
    expect(nextDueDate(31, d(2026, 11, 3))).toEqual(d(2026, 11, 30));
  });
  test('February: 30th is the 28th, or the 29th in a leap year', () => {
    expect(nextDueDate(30, d(2027, 2, 1))).toEqual(d(2027, 2, 28));
    expect(nextDueDate(30, d(2028, 2, 1))).toEqual(d(2028, 2, 29));
  });
  test('passed the clamped day rolls into the next month with its own clamp', () => {
    expect(nextDueDate(31, d(2027, 1, 31))).toEqual(d(2027, 1, 31));
    expect(nextDueDate(30, d(2027, 2, 28))).toEqual(d(2027, 2, 28));
    expect(nextDueDate(29, d(2027, 1, 30))).toEqual(d(2027, 2, 28));
  });
  test('ignores the time of day', () => {
    expect(nextDueDate(5, new Date(2026, 11, 5, 23, 59))).toEqual(d(2026, 12, 5));
  });
});

test('daysBetween counts calendar days', () => {
  expect(daysBetween(new Date(2026, 11, 5, 22), d(2026, 12, 8))).toBe(3);
  expect(daysBetween(d(2026, 12, 5), d(2026, 12, 5))).toBe(0);
  expect(daysBetween(d(2027, 3, 27), d(2027, 3, 29))).toBe(2); // across a DST change elsewhere
});

test('formatDayMonth', () => {
  expect(formatDayMonth(d(2026, 12, 18))).toBe('18 Dec');
  expect(formatDayMonth(d(2027, 1, 2))).toBe('2 Jan');
});

test.each([
  [1, '1st'],
  [2, '2nd'],
  [3, '3rd'],
  [4, '4th'],
  [11, '11th'],
  [12, '12th'],
  [13, '13th'],
  [21, '21st'],
  [22, '22nd'],
  [23, '23rd'],
  [28, '28th'],
  [31, '31st'],
])('ordinal(%i) = %s', (n, s) => {
  expect(ordinal(n)).toBe(s);
});

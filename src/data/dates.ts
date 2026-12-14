const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** 0–11 (as Date.getMonth) → "January"–"December". */
export const fullMonth = (month0: number) => FULL_MONTHS[month0] ?? '';

/** `day` of the month, or the month's last day when the month is shorter (month may overflow). */
export const dayInMonth = (year: number, month: number, day: number) =>
  new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));

/** The next date (today included) that falls on `day`, using the month's last day when it is shorter. */
export function nextDueDate(day: number, today: Date): Date {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const thisMonth = dayInMonth(start.getFullYear(), start.getMonth(), day);
  return thisMonth >= start
    ? thisMonth
    : dayInMonth(start.getFullYear(), start.getMonth() + 1, day);
}

/** The local calendar date as YYYY-MM-DD. */
export const isoDate = (d: Date) =>
  `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** YYYY-MM-DD → that local calendar date (midnight). */
export function fromIsoDate(iso: string): Date {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole calendar days from `from` to `to`, ignoring the time of day and DST. */
export const daysBetween = (from: Date, to: Date) =>
  Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      86_400_000,
  );

/** 1–12 → "Jan"–"Dec". */
export const monthName = (month: number) => MONTHS[month - 1] ?? '';

export const formatDayMonth = (d: Date) => `${String(d.getDate())} ${MONTHS[d.getMonth()] ?? ''}`;

/** "26 Dec 2026". */
export const formatDate = (d: Date) => `${formatDayMonth(d)} ${String(d.getFullYear())}`;

/** "Jan"–"Dec" (any case) → 1–12, else 0. */
export const monthFromName = (s: string) =>
  MONTHS.findIndex((m) => m.toLowerCase() === s.toLowerCase()) + 1;

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${String(n)}${suffix}`;
}

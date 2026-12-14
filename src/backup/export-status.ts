import { daysBetween, formatDayMonth } from '@/data/dates';

const OVERDUE_DAYS = 30;

/** The Settings banner: when the last export was, and whether it's time for a new one. */
export function exportStatus(last: Date | null, today: Date) {
  if (!last) {
    return {
      overdue: true,
      title: 'No backup exported yet',
      sub: 'Export one and keep it off the phone.',
    };
  }
  const days = daysBetween(last, today);
  return days > OVERDUE_DAYS
    ? {
        overdue: true,
        title: `Last export was ${String(days)} days ago`,
        sub: 'Export a new backup and keep it off the phone.',
      }
    : {
        overdue: false,
        title: `Last backup exported ${formatDayMonth(last)}`,
        sub: 'Export one each month, or after adding new cards.',
      };
}

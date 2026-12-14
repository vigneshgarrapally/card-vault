import type { CellStatus, HistoryCell, PaymentHistory } from './bill-status';
import { formatDayMonth, fullMonth, monthName } from './dates';
import { plural } from './wallet';

const STATUS: Record<CellStatus, string> = {
  onTime: 'Paid on time',
  late: 'Paid late',
  notMarked: 'Not marked',
  due: 'Due',
  before: 'Before tracking',
  future: 'Not due yet',
};

const monthYear = (c: HistoryCell) =>
  `${fullMonth(c.due.getMonth())} ${String(c.due.getFullYear())}`;
const marked = (c: HistoryCell) => (c.markedAt ? formatDayMonth(c.markedAt) : '');

/** Spoken label of a grid cell: "October 2026, paid late, marked 21 Oct". */
export function cellLabel(c: HistoryCell): string {
  const what = {
    onTime: `paid on time, marked ${marked(c)}`,
    late: `paid late, marked ${marked(c)}`,
    notMarked: 'not marked. The due date passed',
    due: `due ${formatDayMonth(c.due)}, not marked yet`,
    before: 'before tracking started',
    future: 'not due yet',
  }[c.status];
  return `${monthYear(c)}, ${what}`;
}

/** The line under the grid for the tapped cell. */
export function cellDetail(c: HistoryCell) {
  const due = `Due ${formatDayMonth(c.due)}`;
  const sub = {
    onTime: `${due} · marked paid ${marked(c)}`,
    late: `${due} · marked paid ${marked(c)} · ${plural(c.daysLate, 'day')} late`,
    notMarked: `${due} · never marked paid`,
    due: `${due} · not marked yet`,
    before: `${due} · before tracking started`,
    future: due,
  }[c.status];
  return { title: `${monthYear(c)} · ${STATUS[c.status]}`, sub };
}

/** "1 paid late, 2 not marked" or "No late payments", and since when bills are tracked. */
export function historySummary(h: Pick<PaymentHistory, 'late' | 'notMarked'>, since: Date) {
  const bad = [
    h.late ? `${String(h.late)} paid late` : '',
    h.notMarked ? `${String(h.notMarked)} not marked` : '',
  ].filter(Boolean);
  return {
    clean: bad.length === 0,
    title: bad.length ? bad.join(', ') : 'No late payments',
    sub: `In the last 12 months · tracking since ${monthName(since.getMonth() + 1)} ${String(since.getFullYear())}`,
  };
}

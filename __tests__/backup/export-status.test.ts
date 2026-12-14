import { exportStatus } from '@/backup/export-status';

const today = new Date('2026-12-06T10:00:00');

test('never exported: a warning', () => {
  expect(exportStatus(null, today)).toEqual({
    overdue: true,
    title: 'No backup exported yet',
    sub: 'Export one and keep it off the phone.',
  });
});

test('exported within 30 days: a quiet note with the date', () => {
  expect(exportStatus(new Date('2026-11-06T09:00:00'), today)).toEqual({
    overdue: false,
    title: 'Last backup exported 6 Nov',
    sub: 'Export one each month, or after adding new cards.',
  });
});

test('older than 30 days: a warning with the age', () => {
  expect(exportStatus(new Date('2026-10-26T09:00:00'), today)).toEqual({
    overdue: true,
    title: 'Last export was 41 days ago',
    sub: 'Export a new backup and keep it off the phone.',
  });
});

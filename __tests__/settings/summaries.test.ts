import {
  archivedSummary,
  backupSummary,
  banksSummary,
  peopleSummary,
  personSummary,
  securitySummary,
} from '@/settings/summaries';

test('banks: count with what the page holds', () => {
  expect(banksSummary(1)).toBe('1 bank · helplines, delete');
  expect(banksSummary(14)).toBe('14 banks · helplines, delete');
});

test('people: names in order', () => {
  expect(peopleSummary([{ name: 'Self' }, { name: 'Brother' }, { name: 'Father' }])).toBe(
    'Self, Brother, Father',
  );
});

test('security: fingerprint state and lock delay', () => {
  expect(securitySummary(true, 60_000)).toBe('Fingerprint on · locks after 1 min');
  expect(securitySummary(false, 0)).toBe('Fingerprint off · locks instantly');
  expect(securitySummary(true, 30_000)).toBe('Fingerprint on · locks after 30 s');
  expect(securitySummary(false, 300_000)).toBe('Fingerprint off · locks after 5 min');
});

describe('backup', () => {
  const today = new Date('2026-12-12T18:00:00');
  test('last export date; today’s phone copy by time, older by date', () => {
    expect(
      backupSummary(new Date('2026-12-02T10:00:00'), new Date('2026-12-12T16:16:00'), today),
    ).toBe('Last export 2 Dec · copy on phone 4:16 pm');
    expect(
      backupSummary(new Date('2026-12-02T10:00:00'), new Date('2026-12-10T09:05:00'), today),
    ).toBe('Last export 2 Dec · copy on phone 10 Dec');
    expect(backupSummary(null, new Date('2026-12-12T00:05:00'), today)).toBe(
      'No export yet · copy on phone 12:05 am',
    );
  });
  test('no copy on the phone yet', () => {
    expect(backupSummary(null, null, today)).toBe('No export yet · no copy on phone yet');
  });
});

test('archived: count, or nothing', () => {
  expect(archivedSummary(4)).toBe('4 hidden');
  expect(archivedSummary(0)).toBe('Nothing archived');
});

test('a person: what they own, Self marked as you', () => {
  expect(personSummary({ is_self: 1, accounts: 2, cards: 5, gifts: 3 })).toBe(
    'You · 2 accounts · 5 cards · 3 gift cards',
  );
  expect(personSummary({ is_self: 0, accounts: 1, cards: 0, gifts: 1 })).toBe(
    '1 account · 1 gift card',
  );
  expect(personSummary({ is_self: 0, accounts: 0, cards: 0, gifts: 0 })).toBe('Nothing saved yet');
  expect(personSummary({ is_self: 1, accounts: 0, cards: 0, gifts: 0 })).toBe('You');
});

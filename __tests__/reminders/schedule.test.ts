import * as Notifications from 'expo-notifications';

import { setBillPaid } from '@/data/bill-payments';
import { archiveCard } from '@/data/cards';
import { markGiftUsedUp } from '@/data/gift-cards';
import { refreshReminders } from '@/reminders/schedule';

import { addCard, addGiftCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(() => Promise.resolve()),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve()),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve('id')),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
const N = jest.mocked(Notifications);
const today = new Date('2026-12-06T08:00:00');

beforeEach(() => {
  jest.clearAllMocks();
});

/** Cards were added before `today`, so a passed, unmarked bill counts as overdue. */
const trackedSince1Dec = (db: Awaited<ReturnType<typeof vaultDb>>) =>
  db.runAsync("UPDATE cards SET created_at = '2026-12-01T00:00:00.000Z'");

test('schedules bill and expiry reminders that open the card, never showing numbers', async () => {
  const db = await vaultDb();
  const { id } = await addCard(db, { name: 'Infinia', expiry_month: 1, expiry_year: 2030 });
  await trackedSince1Dec(db);
  await refreshReminders(db, today);
  expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  // Daily 15–19 Dec (due in 3 days … due today, then not marked paid), Jan–Jun bills, expiry.
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(12);
  const first = N.scheduleNotificationAsync.mock.calls[0]?.[0];
  expect(first?.content).toEqual({
    title: 'Infinia bill due in 3 days',
    body: 'Self · due 18 Dec',
    data: { href: `/card/${id}` },
  });
  const all = JSON.stringify(N.scheduleNotificationAsync.mock.calls.map((c) => c[0].content));
  expect(all).not.toContain('1111');
});

test('archived cards are not scheduled; old reminders are cleared', async () => {
  const db = await vaultDb();
  await archiveCard(db, (await addCard(db)).id);
  await refreshReminders(db, today);
  expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  expect(N.getPermissionsAsync).not.toHaveBeenCalled();
  expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('an add-on whose primary is not in the vault gets no bill reminders', async () => {
  const db = await vaultDb();
  await addCard(db, { is_addon: true, due_day: 18, expiry_month: 1, expiry_year: 2030 });
  await refreshReminders(db, today);
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1); // expiry only
  expect(N.scheduleNotificationAsync.mock.calls[0]?.[0].content.title).toBe(
    'Test Credit expires soon',
  );
});

test('asks for permission once; a refusal schedules nothing', async () => {
  const db = await vaultDb();
  await addCard(db);
  N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
  N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
  await refreshReminders(db, today);
  expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
  await refreshReminders(db, today);
  expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
  await refreshReminders(db, today);
  expect(N.scheduleNotificationAsync).toHaveBeenCalled();
});

test('a card whose current bill is paid skips that reminder only', async () => {
  const db = await vaultDb();
  const { id } = await addCard(db, { expiry_month: 1, expiry_year: 2030 });
  await trackedSince1Dec(db);
  await setBillPaid(db, id, '2026-12-18', true);
  await refreshReminders(db, today);
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(7); // Jan–Jun bills + 1 expiry
});

test('gift cards: two expiry reminders that open the gift card, never the number, PIN or amount', async () => {
  const db = await vaultDb();
  const id = await addGiftCard(db, { expiry_date: '2027-03-31' });
  await addGiftCard(db, { brand: 'Never', expiry_date: null });
  await markGiftUsedUp(db, await addGiftCard(db, { brand: 'Used', expiry_date: '2027-03-31' }));
  await refreshReminders(db, today);
  const contents = N.scheduleNotificationAsync.mock.calls.map((c) => c[0].content);
  expect(contents).toEqual([
    {
      title: 'Tanishq gift card expires in 30 days',
      body: 'Self · expires 31 Mar',
      data: { href: `/gift/${id}` },
    },
    {
      title: 'Tanishq gift card expires in 7 days',
      body: 'Self · expires 31 Mar',
      data: { href: `/gift/${id}` },
    },
  ]);
  const all = JSON.stringify(contents);
  expect(all).not.toMatch(/4471|123456|13,345|25,000/);
});

test('reminders are always on: old reminder switches saved as off are ignored', async () => {
  const db = await vaultDb();
  await addCard(db, { expiry_month: 1, expiry_year: 2030 });
  await addGiftCard(db, { expiry_date: '2027-03-31' });
  await trackedSince1Dec(db);
  await db.runAsync(
    "INSERT INTO settings (key, value) VALUES ('remindBills', 'false'), ('remindExpiry', 'false')",
  );
  await refreshReminders(db, today);
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(14); // 12 as above + 2 gift
});

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { paidDuesSql } from '@/data/bill';
import type { Db } from '@/db/types';

import { planGiftReminders, planReminders, type ReminderCard, type ReminderGift } from './plan';

const CHANNEL = 'reminders';

/** Whether Android lets Tijori show notifications (Profile says so when it doesn't). */
export const remindersAllowed = async () => (await Notifications.getPermissionsAsync()).granted;

async function allowed(): Promise<boolean> {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Replace every scheduled reminder with a fresh plan from the vault. Runs on unlock and after
 * changes. Asks for the notification permission the first time there is something to remind.
 */
export async function refreshReminders(db: Db, today = new Date()): Promise<void> {
  const [cards, gifts] = await Promise.all([
    db.getAllAsync<ReminderCard>(
      `SELECT c.id, c.name, c.nickname, p.name AS owner, c.kind, c.primary_card_id, c.due_day,
              c.remind_days_before, c.expiry_month, c.expiry_year,
              c.track_bill_paid, c.created_at, ${paidDuesSql('c.id')}
       FROM cards c JOIN people p ON p.id = c.person_id WHERE c.archived_at IS NULL`,
    ),
    db.getAllAsync<ReminderGift>(
      `SELECT g.id, g.brand, p.name AS owner, g.expiry_date
       FROM gift_cards g JOIN people p ON p.id = g.person_id
       WHERE g.archived_at IS NULL AND g.used_up_at IS NULL AND g.expiry_date IS NOT NULL`,
    ),
  ]);
  // Always on (Bills decision, 12 Dec): no global switches; old remind* prefs are ignored.
  const opts = { today };
  const plan = [...planReminders(cards, opts), ...planGiftReminders(gifts, opts)];
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!plan.length || !(await allowed())) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders',
    importance: AndroidImportance.DEFAULT,
  });
  for (const r of plan) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { href: r.href } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        channelId: CHANNEL,
      },
    });
  }
}

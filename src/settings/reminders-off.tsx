import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { refreshReminders, remindersAllowed } from '@/reminders/schedule';
import { useSession } from '@/vault/session';

import { ActionBanner } from './action-banner';

/**
 * True while Android blocks Tijori's notifications. Checked again on coming back to the app;
 * once allowed, reminders are scheduled right away (nothing was scheduled while blocked).
 */
export function useRemindersOff(): boolean {
  const [off, setOff] = useState(false);
  useEffect(() => {
    let live = true;
    let wasOff = false;
    const check = async () => {
      const ok = await remindersAllowed();
      if (!live) return;
      const { db } = useSession.getState();
      if (ok && wasOff && db) void refreshReminders(db).catch(() => undefined);
      wasOff = !ok;
      setOff(!ok);
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return off;
}

/** Profile's top row while notifications are blocked; "Turn on" opens Android's settings for Tijori. */
export function RemindersOffBanner() {
  if (!useRemindersOff()) return null;
  return (
    <ActionBanner
      title="Reminders are off"
      sub="Tijori can’t show bill and expiry reminders."
      action="Turn on"
      label="Turn on reminders in Android settings"
      onPress={() => void Linking.openSettings()}
    />
  );
}

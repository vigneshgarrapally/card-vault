import { useEffect } from 'react';
import { AppState } from 'react-native';

import { lockDelayNow, shouldLock } from './auto-lock';
import { lock, useSession } from './session';

/**
 * Lock once the app has been away for the chosen delay (Settings): by timer while away, and
 * checked again on return.
 */
export function useAutoLock(): void {
  useEffect(() => {
    let leftAt: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let wait = 0;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leftAt = Date.now();
        wait = lockDelayNow(useSession.getState().prefs.lockDelayMs, leftAt);
        timer = setTimeout(() => void lock(), wait);
      } else if (state === 'active') {
        if (timer) clearTimeout(timer);
        if (shouldLock(leftAt, Date.now(), wait)) void lock();
        leftAt = null;
      }
    });
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
}

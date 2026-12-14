import * as Notifications from 'expo-notifications';
import { Stack, usePathname } from 'expo-router';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { useEffect } from 'react';

import { useNativeAppearance, useTheme } from '@/ui/appearance';
import { useStatusBarStyle } from '@/ui/use-status-bar-style';
import { initSession, useSession } from '@/vault/session';
import { useAutoLock } from '@/vault/use-auto-lock';

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
});

export default function RootLayout() {
  const colors = useTheme();
  useNativeAppearance();
  useStatusBarStyle(usePathname());
  const status = useSession((s) => s.status);
  // FLAG_SECURE: always while locked; while unlocked, as chosen in Settings (on by default).
  const hide = useSession((s) => s.status !== 'unlocked' || s.prefs.hideScreens);
  const tapped = Notifications.useLastNotificationResponse();
  useAutoLock();
  useEffect(() => {
    void (hide ? preventScreenCaptureAsync() : allowScreenCaptureAsync());
  }, [hide]);
  useEffect(() => {
    const href = tapped?.notification.request.content.data?.href;
    const m = typeof href === 'string' ? /^\/(card|gift)\/([\w-]+)$/.exec(href) : null;
    if (!m) return;
    // Opened by the vault layout after Unlock.
    useSession.setState({ pendingHref: `/${m[1] === 'gift' ? 'gift' : 'card'}/${m[2] ?? ''}` });
    Notifications.clearLastNotificationResponse();
  }, [tapped]);
  useEffect(() => {
    void initSession();
  }, []);

  if (status === 'checking') return null;
  // Access control lives in each group's _layout (RouteGuard), not here: Stack.Protected left
  // locked screens in the Back history.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}

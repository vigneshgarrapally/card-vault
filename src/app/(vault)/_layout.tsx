import { router, Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { AddMenu } from '@/nav/add-menu';
import { TabBar } from '@/nav/tab-bar';
import { isTab } from '@/nav/tabs';

import { PasswordPrompt } from '@/vault/password-prompt';
import { RouteGuard } from '@/vault/route-guard';
import { useSession } from '@/vault/session';
import { makeStyles, useTheme } from '@/ui/appearance';

/** A tapped reminder: open its card or gift card once unlocked. */
function OpenTappedReminder() {
  const href = useSession((s) => s.pendingHref);
  useEffect(() => {
    if (!href) return;
    useSession.setState({ pendingHref: null });
    router.push(href);
  }, [href]);
  return null;
}

export default function VaultLayout() {
  const colors = useTheme();
  const styles = useStyles();
  const path = usePathname();
  // One bar under the stack, shown on the top-level screens only.
  return (
    <RouteGuard allow="unlocked">
      <View style={styles.screen}>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
        />
        {isTab(path) ? <TabBar current={path} /> : null}
      </View>
      <AddMenu />
      <PasswordPrompt />
      <OpenTappedReminder />
    </RouteGuard>
  );
}

const useStyles = makeStyles((c) => ({ screen: { flex: 1, backgroundColor: c.bg } }));

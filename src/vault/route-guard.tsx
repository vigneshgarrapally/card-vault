import { Redirect, Slot } from 'expo-router';
import type { ReactNode } from 'react';

import { homeFor } from './home-route';
import { useSession } from './session';

type Allowed = 'new' | 'locked' | 'unlocked';

/**
 * Renders the route (or `children`, e.g. a Stack) only in the allowed lock state, otherwise redirects (replacing history).
 * Runs on every visit, so Back, deep links and stale history can't reach a screen of the wrong state.
 */
export function RouteGuard({
  allow,
  children,
}: {
  allow: Allowed | readonly Allowed[];
  children?: ReactNode;
}) {
  const status = useSession((s) => s.status);
  if (status === 'checking') return null;
  if (!([] as Allowed[]).concat(allow).includes(status)) return <Redirect href={homeFor(status)} />;
  return children ?? <Slot />;
}

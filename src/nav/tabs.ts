import { router } from 'expo-router';

/** The bottom bar's tabs; Banks is the home every other tab sits on. */
export const TABS = [
  { href: '/', label: 'Banks' },
  { href: '/gifts', label: 'Gift cards' },
  { href: '/overview', label: 'Overview' },
  { href: '/settings', label: 'Profile' },
] as const;
export type TabHref = (typeof TABS)[number]['href'];

export const isTab = (path: string): path is TabHref => TABS.some((t) => t.href === path);

/**
 * Banks stays at the bottom of the stack and the other tabs sit one above it, so Android
 * back from Gift cards or Profile lands on Banks and back from Banks leaves the app.
 */
export function goToTab(from: TabHref, to: TabHref, params?: Record<string, string>) {
  if (from === to) return;
  if (to === '/') router.dismissTo({ pathname: '/', params });
  else if (from === '/') router.push(to);
  else router.replace(to);
}

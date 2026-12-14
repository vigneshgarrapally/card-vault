import { RouteGuard } from '@/vault/route-guard';

export default function UnlockLayout() {
  return <RouteGuard allow="locked" />;
}

import { RouteGuard } from '@/vault/route-guard';

export default function SetupLayout() {
  return <RouteGuard allow="new" />;
}

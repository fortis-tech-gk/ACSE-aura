import { requireAdmin } from '@/lib/auth-guard';
import { loadBroadcastsAction } from '@/app/actions/notifications';
import NotificationsClient from './NotificationsClient';

export const dynamic = 'force-dynamic';

export default async function AdminNotificationsPage() {
  await requireAdmin();
  const d = await loadBroadcastsAction();
  return <NotificationsClient {...d} />;
}

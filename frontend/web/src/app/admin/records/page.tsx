import { requireAdmin } from '@/lib/auth-guard';
import { loadRecordsAdminAction } from '@/app/actions/records';
import RecordsClient from './RecordsClient';

export const dynamic = 'force-dynamic';

export default async function AdminRecordsPage() {
  await requireAdmin();
  const d = await loadRecordsAdminAction();
  return <RecordsClient {...d} />;
}

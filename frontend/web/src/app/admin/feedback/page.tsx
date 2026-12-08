import { requireAdmin } from '@/lib/auth-guard';
import { loadFeedbackAction } from '@/app/actions/feedback';
import FeedbackAdminClient from './FeedbackAdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminFeedbackPage() {
  await requireAdmin();
  const d = await loadFeedbackAction();
  return <FeedbackAdminClient {...d} />;
}

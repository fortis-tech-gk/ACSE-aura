import { supabaseAdmin } from '@/lib/supabase';
import PedFeedbackClient from './PedFeedbackClient';

/**
 * /feedback-ped — college PEDs give the ACS AURA x Fortis app feedback here (migration 0090).
 * No login: the PED picks the college, then answers; one answer per college, sending again
 * updates it (saved by the website, src/app/actions/ped-feedback-public.ts).
 */
export const dynamic = 'force-dynamic';

export default async function FeedbackPedPage() {
  const { data } = await supabaseAdmin.from('colleges').select('id, name, code').order('name', { ascending: true });
  const colleges = (data || []).map((c: any) => ({ id: String(c.id), name: String(c.name || '').trim(), code: String(c.code || '').trim() }));
  return <PedFeedbackClient colleges={colleges} />;
}

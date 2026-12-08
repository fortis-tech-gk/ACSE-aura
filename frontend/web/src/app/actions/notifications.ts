'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth-guard';

/**
 * Admin "Send notification" (migration 0081). The website has no push keys, so it queues the
 * message in push_broadcasts and kicks the API, which sends it to every AURA Athletes device
 * (app + website) in the chosen audience. The API's per-minute tick is the fallback.
 */

export type Audience = 'ALL' | 'ATHLETES' | 'PEDS';
/** Screen a tap opens (migration 0089); null = default */
export type OpenScreen = 'order-of-events' | 'events' | 'feedback' | null;
export type Broadcast = {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  open_screen?: OpenScreen;
  status: 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';
  device_count: number | null;
  sent_count: number | null;
  error: string | null;
  created_by: string;
  created_at: string;
  sent_at: string | null;
};

const API = (process.env.AURA_API_URL || 'https://aura-api-1080803822966.asia-south1.run.app').replace(/\/+$/, '');

async function kickApi(): Promise<void> {
  try {
    await fetch(`${API}/api/push-broadcasts/kick`, { method: 'POST', signal: AbortSignal.timeout(25_000), cache: 'no-store' });
  } catch {
    // the API's per-minute tick sends it anyway
  }
}

export async function loadBroadcastsAction(): Promise<{
  broadcasts: Broadcast[];
  devices: { all: number; athletes: number; peds: number };
  error?: string;
}> {
  await requireAdmin();
  const count = (peds: boolean | null) => {
    let q = supabaseAdmin.from('device_push_tokens').select('id', { count: 'exact', head: true }).eq('app', 'athletes');
    if (peds === true) q = q.is('profile_id', null);
    if (peds === false) q = q.not('profile_id', 'is', null);
    return q;
  };
  const [list, all, athletes, peds] = await Promise.all([
    supabaseAdmin.from('push_broadcasts').select('*').order('created_at', { ascending: false }).limit(50),
    count(null),
    count(false),
    count(true),
  ]);
  return {
    broadcasts: (list.data || []) as Broadcast[],
    devices: { all: all.count ?? 0, athletes: athletes.count ?? 0, peds: peds.count ?? 0 },
    error: list.error?.message,
  };
}

export async function sendBroadcastAction(input: { title: string; body: string; audience: Audience; openScreen?: OpenScreen }): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  const audience: Audience = ['ALL', 'ATHLETES', 'PEDS'].includes(input.audience) ? input.audience : 'ALL';
  const openScreen: OpenScreen = input.openScreen === 'order-of-events' || input.openScreen === 'events' || input.openScreen === 'feedback' ? input.openScreen : null;
  if (!title || title.length > 80) return { ok: false, error: 'Title is required (max 80 characters).' };
  if (!body || body.length > 400) return { ok: false, error: 'Message is required (max 400 characters).' };

  // Guard against a double click sending the same message twice
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: dup } = await supabaseAdmin
    .from('push_broadcasts')
    .select('id')
    .eq('title', title)
    .eq('body', body)
    .eq('audience', audience)
    .gte('created_at', since)
    .limit(1);
  if (dup && dup.length) return { ok: false, error: 'This exact message was sent less than a minute ago.' };

  const by = admin.displayName || 'Administrator';
  const { data, error } = await supabaseAdmin.from('push_broadcasts').insert({ title, body, audience, open_screen: openScreen, created_by: by }).select('id').single();
  if (error) return { ok: false, error: error.message };
  await supabaseAdmin.from('admin_audit_logs').insert({ action: 'PUSH_BROADCAST_SENT', details: { id: data.id, title, body, audience, openScreen }, performed_by: by });

  await kickApi();
  revalidatePath('/admin/notifications');
  return { ok: true };
}

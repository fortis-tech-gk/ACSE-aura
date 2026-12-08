/**
 * Admin "Send notification" (migration 0081): the website queues a row in push_broadcasts and
 * kicks POST /api/push-broadcasts/kick; the per-minute PED alert tick is the fallback.
 * A row is claimed by flipping PENDING -> SENDING, so two API instances never send it twice.
 */
import { supabase } from '../config/supabase';
import { sendToTokens } from './push';

const PAGE = 1000;

async function audienceTokens(audience: string): Promise<string[]> {
  const out: string[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from('device_push_tokens').select('expo_push_token').eq('app', 'athletes');
    if (audience === 'ATHLETES') q = q.not('profile_id', 'is', null);
    if (audience === 'PEDS') q = q.is('profile_id', null);
    const { data, error } = await q.order('expo_push_token').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []).map((r: any) => r.expo_push_token as string));
    if (!data || data.length < PAGE) break;
  }
  return Array.from(new Set(out.filter(Boolean)));
}

let running = false;

/** Send every PENDING broadcast (oldest first). Returns how many were processed. */
export async function processPushBroadcasts(): Promise<number> {
  if (running) return 0;
  running = true;
  let done = 0;
  try {
    for (let round = 0; round < 5; round++) {
      const { data: pending } = await supabase
        .from('push_broadcasts')
        .select('id')
        .eq('status', 'PENDING')
        .order('created_at')
        .limit(10);
      for (const p of pending || []) {
        const { data: claimed } = await supabase
          .from('push_broadcasts')
          .update({ status: 'SENDING', claimed_at: new Date().toISOString() })
          .eq('id', p.id)
          .eq('status', 'PENDING')
          .select('id, title, body, audience, open_screen')
          .maybeSingle();
        if (!claimed) continue; // another instance took it
        try {
          const tokens = await audienceTokens(claimed.audience);
          const sent = await sendToTokens(tokens, {
            title: claimed.title,
            body: claimed.body,
            // `screen` (0089): which screen a tap opens in the app / website
            data: claimed.open_screen
              ? { kind: 'announcement', broadcastId: claimed.id, screen: claimed.open_screen }
              : { kind: 'announcement', broadcastId: claimed.id },
          });
          await supabase
            .from('push_broadcasts')
            .update({
              status: 'SENT',
              device_count: tokens.length,
              sent_count: sent,
              sent_at: new Date().toISOString(),
            })
            .eq('id', claimed.id);
        } catch (err: any) {
          await supabase
            .from('push_broadcasts')
            .update({
              status: 'FAILED',
              error: String(err?.message || err).slice(0, 500),
            })
            .eq('id', claimed.id);
        }
        done += 1;
      }
      if (!pending || pending.length === 0) break; // re-check: a kick may have queued more meanwhile
    }
  } finally {
    running = false;
  }
  return done;
}

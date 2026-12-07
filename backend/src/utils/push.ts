/**
 * Server → phone push notifications.
 *   - AURA apps (Android / iOS builds): Expo Push Service, token "ExponentPushToken[...]".
 *   - AURA Athletes on the website (/athlete, for iPhones without the app): Web Push (VAPID).
 *     The browser's PushSubscription is stored as JSON in the same `expo_push_token` column
 *     (it always starts with "{"), with platform NULL (the column's CHECK allows android/ios only).
 * Tokens are registered in `device_push_tokens` (migration 0021).
 * Sending is best-effort and never blocks or fails the API request that triggered it.
 */
import webpush from 'web-push';
import { supabase } from '../config/supabase';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;

// --------------------------------------------------------------------------------------------
// Web Push (website)
// --------------------------------------------------------------------------------------------

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
/** Contact for the push services: "mailto:<a real address>" or the website's https URL (Apple checks it) */
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || '';
const webPushReady = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT);
if (webPushReady) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch (err) {
    console.warn('Web push VAPID keys rejected:', (err as Error).message);
  }
}

/** Public VAPID key the website subscribes with; null when web push is not configured */
export function webPushPublicKey(): string | null {
  return webPushReady ? VAPID_PUBLIC_KEY : null;
}

export const isWebPushToken = (token: string) => token.startsWith('{');

/** Only the browsers' own push services: the server POSTs to this URL, so never an arbitrary host */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^push\.apple\.com$/];

/**
 * A browser PushSubscription (object or JSON string) → the normalized JSON stored as the token,
 * or null when it is not a valid subscription from a known push service.
 */
export function normalizeWebSubscription(raw: unknown): string | null {
  let sub: any = raw;
  if (typeof raw === 'string') {
    try {
      sub = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : '';
  const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : '';
  const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : '';
  if (!endpoint || endpoint.length > 1000 || !/^[A-Za-z0-9_-]{20,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,100}$/.test(auth)) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return null;
  return JSON.stringify({ endpoint, keys: { p256dh, auth } });
}

let warnedNoVapid = false;

async function sendWeb(tokens: string[], message: PushMessage): Promise<number> {
  if (!tokens.length) return 0;
  if (!webPushReady) {
    if (!warnedNoVapid) console.warn('Web push skipped: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT not set');
    warnedNoVapid = true;
    return 0;
  }
  const payload = JSON.stringify({ title: message.title, body: message.body, data: message.data });
  const dead: string[] = [];
  let sent = 0;
  for (let i = 0; i < tokens.length; i += CHUNK) {
    const batch = tokens.slice(i, i + CHUNK);
    await Promise.all(
      batch.map(async (token) => {
        try {
          await webpush.sendNotification(JSON.parse(token), payload, { TTL: 15 * 60, urgency: 'high' });
          sent += 1;
        } catch (err: any) {
          // 404 / 410: the subscription expired or the site was removed from the home screen
          if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(token);
          else console.warn('Web push send failed:', err?.statusCode || '', err?.body || err?.message);
        }
      })
    );
  }
  if (dead.length) await supabase.from('device_push_tokens').delete().in('expo_push_token', dead);
  return sent;
}

export type PushMessage = {
  title: string;
  body: string;
  /** `kind` other than 'call-room-reminder' makes the app refetch and reschedule reminders */
  data: Record<string, unknown> & { kind: string };
};

/** `webOnly`: skip the apps (they schedule call room reminders on the phone themselves) */
export async function sendPushToProfiles(profileIds: string[], message: PushMessage, opts: { webOnly?: boolean } = {}): Promise<number> {
  const ids = Array.from(new Set(profileIds.filter(Boolean)));
  if (ids.length === 0) return 0;

  let q = supabase.from('device_push_tokens').select('expo_push_token').eq('app', 'athletes').in('profile_id', ids);
  if (opts.webOnly) q = q.like('expo_push_token', '{%');
  const { data: rows, error } = await q;
  if (error || !rows || rows.length === 0) return 0;
  return sendToTokens(rows.map((r: any) => r.expo_push_token as string), message);
}

/** Push to the PED phones of these colleges (PED login in the athletes app) */
export async function sendPushToColleges(collegeIds: string[], message: PushMessage): Promise<number> {
  const ids = Array.from(new Set(collegeIds.filter(Boolean)));
  if (ids.length === 0) return 0;

  const { data: rows, error } = await supabase
    .from('device_push_tokens')
    .select('expo_push_token')
    .eq('app', 'athletes')
    .is('profile_id', null)
    .in('college_id', ids);
  if (error || !rows || rows.length === 0) return 0;
  return sendToTokens(rows.map((r: any) => r.expo_push_token as string), message);
}

export async function sendToTokens(all: string[], message: PushMessage): Promise<number> {
  let sent = await sendWeb(all.filter(isWebPushToken), message);
  const tokens = all.filter((t) => !isWebPushToken(t));
  for (let i = 0; i < tokens.length; i += CHUNK) {
    const batch = tokens.slice(i, i + CHUNK);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(
          batch.map((to) => ({
            to,
            title: message.title,
            body: message.body,
            data: message.data,
            sound: 'default',
            priority: 'high',
            channelId: 'call-room',
          }))
        ),
      });
      const json: any = await res.json().catch(() => null);
      const tickets: any[] = Array.isArray(json?.data) ? json.data : [];
      // Remove tokens for uninstalled apps / revoked permissions
      const dead = tickets
        .map((t, idx) => (t?.status === 'error' && t?.details?.error === 'DeviceNotRegistered' ? batch[idx] : null))
        .filter(Boolean) as string[];
      if (dead.length > 0) await supabase.from('device_push_tokens').delete().in('expo_push_token', dead);
      sent += tickets.filter((t) => t?.status === 'ok').length;
    } catch (err) {
      console.warn('Expo push send failed:', (err as Error).message);
    }
  }
  return sent;
}

/** Every athlete competing in a heat: individual entries + all members of relay teams in it */
async function heatProfileIds(heatId: string): Promise<{ ids: string[]; eventName: string; heatNumber: number | null }> {
  const { data: heat } = await supabase
    .from('heats')
    .select('heat_number, events ( name ), heat_athletes ( profile_id, relay_team_id )')
    .eq('id', heatId)
    .maybeSingle();
  if (!heat) return { ids: [], eventName: 'your event', heatNumber: null };

  const entries: any[] = (heat as any).heat_athletes || [];
  const ids = entries.map((e) => e.profile_id).filter(Boolean);
  const teamIds = entries.map((e) => e.relay_team_id).filter(Boolean);
  if (teamIds.length > 0) {
    const { data: members } = await supabase.from('relay_members').select('profile_id').in('relay_team_id', teamIds);
    ids.push(...(members || []).map((m: any) => m.profile_id));
  }
  return { ids, eventName: (heat as any).events?.name || 'your event', heatNumber: heat.heat_number ?? null };
}

/** Fire-and-forget push when a heat's status changes in a way athletes must know about. */
export function notifyHeatStatusChange(heatId: string, status: string): void {
  if (status !== 'CALL_ROOM') return;
  (async () => {
    const { ids, eventName, heatNumber } = await heatProfileIds(heatId);
    await sendPushToProfiles(ids, {
      title: `📣 Call room OPEN — ${eventName}`,
      body: `${heatNumber ? `Heat ${heatNumber}: ` : ''}Report to the Call Room now with your ID card.`,
      data: { kind: 'call-room-open', heatId },
    });
  })().catch((err) => console.warn('notifyHeatStatusChange failed:', err?.message));
}

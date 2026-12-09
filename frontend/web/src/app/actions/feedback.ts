'use server';

import { createHash } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth-guard';
import { getClientIp } from '@/lib/login-throttle';
import { fetchAllRows } from '@/lib/db-fetch-all';
import { MEET_AREAS, MEET_ROLES, type MeetFeedbackInput } from '@/lib/meet-feedback';

/**
 * Feedback forms (migration 0090).
 *  - submitMeetFeedbackAction: the public Dr. ACS meet form on /feedback (no login).
 *  - loadFeedbackAction: /admin/feedback — meet answers + app answers from athletes and PEDs.
 * App feedback itself is written by the API (/api/athlete/feedback, /api/ped/feedback).
 */

/** Many athletes share the venue Wi-Fi, so the per-IP cap is generous; it only stops floods */
const IP_LIMIT_PER_10_MIN = 150;

function clean(v: unknown, max: number): string | null {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
}
function cleanLong(v: unknown): string | null {
  const s = String(v ?? '').trim().slice(0, 2000);
  return s || null;
}

export async function submitMeetFeedbackAction(input: MeetFeedbackInput): Promise<{ ok: boolean; error?: string }> {
  // Bots fill every field; people never see this one
  if (input?.website) return { ok: true };

  const name = clean(input?.name, 120);
  const college = clean(input?.college, 200);
  const role = MEET_ROLES.some((r) => r.key === input?.role) ? input.role : null;
  if (!name) return { ok: false, error: 'Please enter your name.' };
  if (!college) return { ok: false, error: 'Please enter your college.' };
  if (!role) return { ok: false, error: 'Please tick how you attended: athlete, team manager / PED, official, volunteer or supporting staff.' };

  const ratings: Record<string, number> = {};
  for (const a of MEET_AREAS) {
    const n = Number(input?.ratings?.[a.key]);
    if (Number.isInteger(n) && n >= 1 && n <= 5) ratings[a.key] = n;
  }
  if (!Object.keys(ratings).length) return { ok: false, error: 'Please rate at least one area of the meet.' };
  const days = Array.from(new Set((input?.days || []).map(Number).filter((d) => [1, 2, 3, 4].includes(d)))).sort();

  const ip = await getClientIp();
  const ipHash = createHash('sha256').update(`aura-feedback:${ip}`).digest('hex').slice(0, 32);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await supabaseAdmin
    .from('meet_feedback')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('created_at', since);
  if ((count ?? 0) >= IP_LIMIT_PER_10_MIN) return { ok: false, error: 'Too many forms from this network. Please try again in a few minutes.' };

  const { error } = await supabaseAdmin.from('meet_feedback').insert({
    name,
    college,
    usn: clean(input?.usn, 40)?.toUpperCase() ?? null,
    events: clean(input?.events, 300),
    contact: clean(input?.contact, 120),
    role,
    days,
    ratings,
    liked: cleanLong(input?.liked),
    problem: cleanLong(input?.problem),
    delays: cleanLong(input?.delays),
    thanks: cleanLong(input?.thanks),
    ip_hash: ipHash,
  });
  if (error) return { ok: false, error: 'Could not send your feedback. Please try again.' };
  return { ok: true };
}

export type MeetFeedbackRow = {
  id: string;
  name: string;
  college: string;
  usn: string | null;
  events: string | null;
  contact: string | null;
  role: string;
  days: number[];
  ratings: Record<string, number>;
  liked: string | null;
  problem: string | null;
  delays: string | null;
  thanks: string | null;
  created_at: string;
};
export type AppFeedbackRow = {
  id: string;
  respondent: 'ATHLETE' | 'PED';
  platform: string | null;
  ratings: Record<string, number>;
  would_use: string | null;
  liked: string | null;
  improve: string | null;
  updated_at: string;
  who: string;
  college: string;
};

export async function loadFeedbackAction(): Promise<{ meet: MeetFeedbackRow[]; app: AppFeedbackRow[] }> {
  await requireAdmin();
  const [meet, app] = await Promise.all([
    fetchAllRows<MeetFeedbackRow>(
      () =>
        supabaseAdmin
          .from('meet_feedback')
          .select('id, name, college, usn, events, contact, role, days, ratings, liked, problem, delays, thanks, created_at')
          .order('created_at', { ascending: false }).order('id') as any
    ),
    fetchAllRows<any>(
      () =>
        supabaseAdmin
          .from('app_feedback')
          .select('id, respondent, platform, ratings, would_use, liked, improve, updated_at, profiles ( sslc_name, bid_number ), colleges ( code, name )')
          .order('updated_at', { ascending: false }).order('id') as any
    ),
  ]);
  return {
    meet,
    app: app.map((r: any) => {
      const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      const c = Array.isArray(r.colleges) ? r.colleges[0] : r.colleges;
      return {
        id: r.id,
        respondent: r.respondent,
        platform: r.platform,
        ratings: r.ratings || {},
        would_use: r.would_use,
        liked: r.liked,
        improve: r.improve,
        updated_at: r.updated_at,
        who: r.respondent === 'PED' ? `PED ${c?.code ?? ''}`.trim() : `${p?.sslc_name ?? 'Athlete'}${p?.bid_number ? ` (#${p.bid_number})` : ''}`,
        college: c ? `${c.code} · ${c.name}` : '',
      };
    }),
  };
}

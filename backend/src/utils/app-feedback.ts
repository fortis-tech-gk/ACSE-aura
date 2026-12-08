import { Response } from 'express';
import { supabase } from '../config/supabase';
import { sendDbError } from './db-error';

/**
 * ACS AURA x Fortis app feedback (migration 0090). Athletes answer once per athlete, PEDs once
 * per college login; sending again updates the answer. The rating keys must match the forms in
 * frontend/mobile/src/lib/app-feedback.ts and frontend/web/src/lib/athlete-app/app-feedback.ts.
 */
export type Respondent = 'ATHLETE' | 'PED';

export const RATING_KEYS: Record<Respondent, string[]> = {
  ATHLETE: ['login', 'pass', 'events', 'reminders', 'results', 'stay', 'speed', 'overall'],
  PED: ['login', 'callroom', 'reserves', 'relays', 'results', 'alerts', 'speed', 'overall'],
};

const SELECT = 'ratings, would_use, liked, improve, updated_at';

function text(v: unknown): string | null {
  const s = String(v ?? '').trim().slice(0, 2000);
  return s || null;
}

/** GET: { submitted, feedback } */
export async function getAppFeedback(res: Response, respondent: Respondent, id: string) {
  const q = supabase.from('app_feedback').select(SELECT).eq('respondent', respondent);
  const { data, error } = await (respondent === 'ATHLETE' ? q.eq('profile_id', id) : q.eq('college_id', id)).maybeSingle();
  if (error) return sendDbError(res, error);
  return res.json({ submitted: !!data, feedback: data || null });
}

/** POST: { ratings: {key: 1..5}, wouldUse, liked, improve, platform } — overall rating required */
export async function saveAppFeedback(res: Response, respondent: Respondent, ids: { profileId?: string; collegeId: string | null }, body: any) {
  const ratings: Record<string, number> = {};
  const raw = body?.ratings && typeof body.ratings === 'object' ? body.ratings : {};
  for (const k of RATING_KEYS[respondent]) {
    const n = Number(raw[k]);
    if (Number.isInteger(n) && n >= 1 && n <= 5) ratings[k] = n;
  }
  if (!ratings.overall) return res.status(400).json({ error: 'Please rate the app overall (1 to 5 stars).' });
  const wouldUse = ['YES', 'MAYBE', 'NO'].includes(body?.wouldUse) ? body.wouldUse : null;
  const platform = ['android', 'ios', 'web'].includes(body?.platform) ? body.platform : null;
  const row = {
    respondent,
    profile_id: ids.profileId ?? null,
    college_id: ids.collegeId,
    platform,
    ratings,
    would_use: wouldUse,
    liked: text(body?.liked),
    improve: text(body?.improve),
    updated_at: new Date().toISOString(),
  };

  // One row per athlete / per college PED: update it if it is there, else insert
  const find = supabase.from('app_feedback').select('id').eq('respondent', respondent);
  const { data: existing, error: findErr } = await (respondent === 'ATHLETE' ? find.eq('profile_id', ids.profileId!) : find.eq('college_id', ids.collegeId!)).maybeSingle();
  if (findErr) return sendDbError(res, findErr);
  const { error } = existing
    ? await supabase.from('app_feedback').update(row).eq('id', existing.id)
    : await supabase.from('app_feedback').insert(row);
  if (error) {
    // Two taps at once: the unique index refused the second insert, the first one is saved
    if ((error as any).code === '23505') return res.json({ success: true });
    return sendDbError(res, error);
  }
  return res.json({ success: true });
}

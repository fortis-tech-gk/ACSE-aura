'use server';

import { supabaseAdmin } from '@/lib/supabase';

/**
 * /feedback-ped without a login: the PED picks the college and sends the ACS AURA x Fortis app
 * feedback (app_feedback, migration 0090). Same rules as POST /api/ped/feedback in the API
 * (backend/src/utils/app-feedback.ts): one answer per college, sending again updates it.
 */

import { PED_SUPPORT_QUESTIONS } from '@/lib/athlete-app/app-feedback';

const PED_RATING_KEYS = ['login', 'callroom', 'reserves', 'relays', 'results', 'alerts', 'speed', 'overall', ...PED_SUPPORT_QUESTIONS.map((q) => q.key)];

const text = (v: unknown) => String(v ?? '').trim().slice(0, 2000) || null;

export async function submitPublicPedFeedbackAction(
  collegeId: string,
  body: { ratings?: Record<string, unknown>; wouldUse?: unknown; liked?: unknown; improve?: unknown }
): Promise<{ success: boolean; error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(String(collegeId || ''))) return { success: false, error: 'Pick your college first.' };

  const ratings: Record<string, number> = {};
  const raw = body?.ratings && typeof body.ratings === 'object' ? body.ratings : {};
  for (const k of PED_RATING_KEYS) {
    const n = Number(raw[k]);
    if (Number.isInteger(n) && n >= 1 && n <= 5) ratings[k] = n;
  }
  if (!ratings.overall) return { success: false, error: 'Please rate the app overall (1 to 5 stars).' };

  const { data: college } = await supabaseAdmin.from('colleges').select('id').eq('id', collegeId).maybeSingle();
  if (!college) return { success: false, error: 'College not found. Pick it again from the list.' };

  const row = {
    respondent: 'PED',
    profile_id: null,
    college_id: collegeId,
    platform: 'web',
    ratings,
    would_use: ['YES', 'MAYBE', 'NO'].includes(String(body?.wouldUse)) ? String(body.wouldUse) : null,
    liked: text(body?.liked),
    improve: text(body?.improve),
    updated_at: new Date().toISOString(),
  };

  const { data: existing, error: findErr } = await supabaseAdmin
    .from('app_feedback')
    .select('id')
    .eq('respondent', 'PED')
    .eq('college_id', collegeId)
    .maybeSingle();
  if (findErr) return { success: false, error: 'Could not send. Please try again.' };

  const { error } = existing
    ? await supabaseAdmin.from('app_feedback').update(row).eq('id', existing.id)
    : await supabaseAdmin.from('app_feedback').insert(row);
  // Two taps at once: the unique index refused the second insert, the first one is saved
  if (error && (error as any).code !== '23505') {
    console.error('public PED feedback:', error.message);
    return { success: false, error: 'Could not send. Please try again.' };
  }
  return { success: true };
}

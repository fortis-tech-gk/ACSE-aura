'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth-guard';
import { parseMetres, parseTime } from '@/lib/result-marks';
import { compareToRecord, markKind, type EventRecord, type MarkKind } from '@/lib/records';

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const DONE = ['COMPLETED', 'OFFICIAL'];

export type RecordEvent = { code: string; name: string; gender: string | null; category: string };
export type MeetBest = { event_code: string; event_name: string; kind: 'VTU' | 'NATIONAL'; status: 'BROKEN' | 'EQUAL'; mark: number; holder: string; college: string };

/** Every event, its two records, and the marks from this meet that break or equal one */
export async function loadRecordsAdminAction(): Promise<{ events: RecordEvent[]; records: EventRecord[]; meet: MeetBest[]; error?: string; missingTable?: boolean }> {
  await requireAdmin();
  const [ev, rec] = await Promise.all([
    supabaseAdmin.from('events').select('code, name, gender, category').order('name'),
    supabaseAdmin.from('event_records').select('event_code, kind, mark, holder, college, year, meet'),
  ]);
  if (ev.error) return { events: [], records: [], meet: [], error: ev.error.message };
  if (rec.error) return { events: [], records: [], meet: [], error: rec.error.message, missingTable: true };
  const events = (ev.data || []) as RecordEvent[];
  const records = (rec.data || []) as EventRecord[];
  const byKey = new Map(records.map((r) => [`${r.event_code}|${r.kind}`, r]));

  // Best mark per event over every finished heat (track, field, vertical jump)
  const { data: heats } = await supabaseAdmin
    .from('heats')
    .select(
      `id, events(code, name, category),
       heat_athletes(profiles(sslc_name, squads(colleges(code))), relay_teams(squads(colleges(code))),
         track_results(time_seconds, status), field_attempts(attempt_type, mark_meters), vertical_jump_attempts(bar_height_meters, result))`
    )
    .in('status', DONE);
  const best = new Map<string, { name: string; kind: MarkKind; value: number; holder: string; college: string }>();
  for (const h of (heats || []) as any[]) {
    const e = one<any>(h.events);
    if (!e || e.category === 'combined') continue;
    const mk = markKind(e.category);
    for (const a of h.heat_athletes || []) {
      const p = one<any>(a.profiles);
      const t = one<any>(a.relay_teams);
      const college = one<any>(one<any>((p || t)?.squads)?.colleges)?.code || '';
      let v: number | null = null;
      if (e.category === 'field_vertical_jump') {
        const c = (a.vertical_jump_attempts || []).filter((x: any) => x.result === 'O').map((x: any) => Number(x.bar_height_meters));
        v = c.length ? Math.max(...c) : null;
      } else if (mk === 'field') {
        const m = (a.field_attempts || []).filter((x: any) => x.attempt_type === 'VALID' && x.mark_meters != null).map((x: any) => Number(x.mark_meters));
        v = m.length ? Math.max(...m) : null;
      } else {
        const tr = one<any>(a.track_results);
        v = tr?.status === 'FINISHED' && tr.time_seconds != null ? Number(tr.time_seconds) : null;
      }
      if (v == null) continue;
      const cur = best.get(e.code);
      if (!cur || (mk === 'track' ? v < cur.value : v > cur.value)) best.set(e.code, { name: e.name, kind: mk, value: v, holder: p?.sslc_name || `${college} relay team`, college });
    }
  }
  const meet: MeetBest[] = [];
  for (const [code, b] of best) {
    for (const kind of ['NATIONAL', 'VTU'] as const) {
      const r = byKey.get(`${code}|${kind}`);
      const st = compareToRecord(b.kind, b.value, r ? Number(r.mark) : null);
      if (st) meet.push({ event_code: code, event_name: b.name, kind, status: st, mark: b.value, holder: b.holder, college: b.college });
    }
  }
  return { events, records, meet };
}

/** Create / replace one record. The previous holder goes into history. */
export async function saveRecordAction(input: { event_code: string; kind: 'VTU' | 'NATIONAL'; mark: string; holder: string; college: string; year: string; meet: string; category: string }): Promise<{ success: boolean; error?: string }> {
  const admin = await requireAdmin();
  const mk = markKind(input.category);
  const raw = input.mark.trim();
  const mark = mk === 'track' ? parseTime(raw) : mk === 'field' ? parseMetres(raw) : Number(raw) > 0 ? Math.round(Number(raw)) : null;
  if (mark == null) return { success: false, error: mk === 'track' ? 'Type the time, e.g. 10.31 or 1:52.34' : mk === 'field' ? 'Type the distance / height in metres, e.g. 7.42' : 'Type the points, e.g. 6100' };
  const year = input.year.trim() ? Number(input.year) : null;
  if (year != null && (!Number.isInteger(year) || year < 1900 || year > 2100)) return { success: false, error: 'Year is not valid.' };

  const { data: old, error: rErr } = await supabaseAdmin.from('event_records').select('*').eq('event_code', input.event_code).eq('kind', input.kind).maybeSingle();
  if (rErr) return { success: false, error: rErr.message };
  const history = Array.isArray(old?.history) ? old.history : [];
  if (old) history.push({ mark: old.mark, holder: old.holder, college: old.college, year: old.year, meet: old.meet, replaced_at: new Date().toISOString() });
  const { error } = await supabaseAdmin.from('event_records').upsert({
    event_code: input.event_code, kind: input.kind, mark,
    holder: input.holder.trim() || null, college: input.college.trim() || null, year, meet: input.meet.trim() || null,
    history, updated_at: new Date().toISOString(),
  });
  if (error) return { success: false, error: error.message };
  await supabaseAdmin.from('admin_audit_logs').insert({ action: 'EVENT_RECORD_SAVED', details: { event_code: input.event_code, kind: input.kind, mark, old: old ? { mark: old.mark, holder: old.holder } : null }, performed_by: admin.displayName || 'Administrator' });
  revalidatePath('/admin/records');
  revalidatePath('/results');
  return { success: true };
}

export async function deleteRecordAction(event_code: string, kind: 'VTU' | 'NATIONAL'): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  const { error } = await supabaseAdmin.from('event_records').delete().eq('event_code', event_code).eq('kind', kind);
  if (error) return { success: false, error: error.message };
  revalidatePath('/admin/records');
  revalidatePath('/results');
  return { success: true };
}

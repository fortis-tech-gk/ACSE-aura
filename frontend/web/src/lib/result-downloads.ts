/**
 * Data for /admin/result-downloads: every FINAL grouped by event, with its schedule slot and the
 * time it was finished. Server-only (service-role client).
 *
 * "Finished at": heats have no completion timestamp, so it is the time the final's points were
 * awarded (team_points.created_at, written by allocate_event_points when the referee — or a
 * vendor-sheet script — finishes the final; re-finishing a corrected final moves it). A finished
 * final with no points falls back to its call room close time.
 */
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows, fetchInChunks } from '@/lib/db-fetch-all';
import type { FinalRow } from '@/app/admin/result-downloads/DownloadsClient';

const DONE = ['COMPLETED', 'OFFICIAL'];
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

const maxIso = (a: string | null, b: string | null) => (!a ? b : !b ? a : new Date(b) > new Date(a) ? b : a);

export async function loadFinals(): Promise<{ finals: FinalRow[]; error: string | null }> {
  let heats: any[];
  try {
    heats = await fetchAllRows<any>(() =>
      supabaseAdmin
        .from('heats')
        .select('id, heat_number, status, call_room_closed_at, events!inner(id, code, name, gender, category), schedule_items(scheduled_time, schedule_sessions(session_date))')
        .eq('stage', 'FINAL')
        .order('id')
    );
  } catch (e) {
    return { finals: [], error: (e as Error).message };
  }

  // When each finished final heat had its points awarded
  const doneIds = heats.filter((h) => DONE.includes(h.status)).map((h) => h.id as string);
  const pointsAt = new Map<string, string>();
  try {
    const tp = await fetchInChunks<{ heat_id: string; created_at: string }>(doneIds, (part) =>
      fetchAllRows(() => supabaseAdmin.from('team_points').select('heat_id, created_at').in('heat_id', part).order('id'))
    );
    for (const r of tp) pointsAt.set(r.heat_id, maxIso(pointsAt.get(r.heat_id) ?? null, r.created_at)!);
  } catch {
    // No finish times: the list still works, in schedule order
  }

  const byEvent = new Map<string, FinalRow>();
  for (const h of heats) {
    const ev = one<any>(h.events);
    if (!ev) continue;
    const si = one<any>(h.schedule_items);
    const day: string | null = one<any>(si?.schedule_sessions)?.session_date ?? null;
    const time: string | null = si?.scheduled_time ? String(si.scheduled_time).slice(0, 5) : null;
    const row: FinalRow = byEvent.get(ev.id) || {
      id: ev.id,
      code: ev.code,
      name: ev.name,
      gender: ev.gender,
      category: String(ev.category || ''),
      day,
      time,
      sections: 0,
      done: 0,
      status: h.status,
      finishedAt: null,
    };
    row.sections += 1;
    if (DONE.includes(h.status)) {
      row.done += 1;
      row.finishedAt = maxIso(row.finishedAt, pointsAt.get(h.id) ?? h.call_room_closed_at ?? null);
    } else row.status = h.status;
    // Earliest section = when the final is scheduled
    if (day && (!row.day || `${day} ${time}` < `${row.day} ${row.time}`)) {
      row.day = day;
      row.time = time;
    }
    byEvent.set(ev.id, row);
  }
  const finals = [...byEvent.values()];
  for (const f of finals) {
    if (f.done < f.sections) f.finishedAt = null;
    else if (f.status !== 'OFFICIAL') f.status = 'COMPLETED';
  }
  return { finals, error: null };
}


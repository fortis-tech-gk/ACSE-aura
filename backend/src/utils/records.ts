import { supabase } from '../config/supabase';

/** VTU / Indian national record of an event, formatted for the score sheet header (table event_records) */
export type SheetRecord = { mark: string; holder: string | null; college: string | null; year: number | null };
export type SheetRecords = { vtu: SheetRecord | null; national: SheetRecord | null };

function fmtSeconds(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec - h * 3600 - m * 60;
  const ss = s.toFixed(2).padStart(5, '0');
  if (h) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  if (m) return `${m}:${ss}`;
  return s.toFixed(2);
}

export function formatRecordMark(category: string, mark: number): string {
  if (category === 'combined') return `${Math.round(mark)} pts`;
  if (category.startsWith('field')) return `${mark.toFixed(2)} m`;
  return fmtSeconds(mark);
}

export async function recordsForEvent(code: string | null | undefined, category: string | null | undefined): Promise<SheetRecords> {
  const out: SheetRecords = { vtu: null, national: null };
  if (!code) return out;
  try {
    const { data } = await supabase.from('event_records').select('kind, mark, holder, college, year').eq('event_code', String(code).toUpperCase());
    for (const r of (data || []) as any[]) {
      const rec: SheetRecord = { mark: formatRecordMark(category || '', Number(r.mark)), holder: r.holder ?? null, college: r.college ?? null, year: r.year ?? null };
      if (r.kind === 'VTU') out.vtu = rec;
      else if (r.kind === 'NATIONAL') out.national = rec;
    }
  } catch {
    /* records are decoration: never fail a heat load because of them */
  }
  return out;
}

/** One athlete (or relay team) whose result in a finalized heat beats the VTU / national record */
export type RecordBroken = {
  kind: 'VTU' | 'NATIONAL';
  event: string;
  who: string;
  bib: number | null;
  college: string | null;
  mark: string;
  oldMark: string;
  oldHolder: string | null;
  oldYear: number | null;
  /** Sprints / horizontal jumps with a tail wind over +2.0 m/s: faster than the record but not valid as one */
  windAssisted: number | null;
};

const WIND_EVENTS = /^(100M|200M|100H|110H|LJ|TJ)-/i;

/**
 * Results of a heat that beat (strictly) the stored VTU or national record of its event.
 * Track / road / relays: lower time; jumps and throws: higher mark; decathlon / heptathlon: higher total.
 * Never throws: a record check must not stop a heat from being finalized.
 */
export async function recordsBrokenInHeat(heatId: string, ev: { name?: string; code?: string; category?: string } | null | undefined): Promise<RecordBroken[]> {
  try {
    const code = String(ev?.code || '').toUpperCase();
    const category = String(ev?.category || '');
    if (!code) return [];
    const { data: recs } = await supabase.from('event_records').select('kind, mark, holder, year').eq('event_code', code);
    if (!recs?.length) return [];
    const { data: rows } = await supabase
      .from('heat_athletes')
      .select(`id, profiles(sslc_name, bid_number, squads(colleges(name, code))), relay_teams(squads(colleges(name, code))),
        track_results(time_seconds, status, wind_reading), field_attempts(mark_meters, attempt_type, wind_reading),
        vertical_jump_attempts(bar_height_meters, result), combined_results(points, status)`)
      .eq('heat_id', heatId);
    const one = (v: any) => (Array.isArray(v) ? v[0] : v) || null;
    const lowerIsBetter = !category.startsWith('field') && category !== 'combined';

    const perfs: { who: string; bib: number | null; college: string | null; value: number; wind: number | null }[] = [];
    for (const r of (rows || []) as any[]) {
      const p = one(r.profiles);
      const team = one(r.relay_teams);
      const col = one(one(p?.squads)?.colleges) || one(one(team?.squads)?.colleges);
      let value: number | null = null;
      let wind: number | null = null;
      if (category === 'combined') {
        const list = (r.combined_results || []) as any[];
        if (list.length) value = list.reduce((s, c) => s + Number(c.points || 0), 0);
      } else if (category === 'field_vertical_jump') {
        const ok = ((r.vertical_jump_attempts || []) as any[]).filter((a) => a.result === 'O').map((a) => Number(a.bar_height_meters));
        if (ok.length) value = Math.max(...ok);
      } else if (category.startsWith('field')) {
        const valid = ((r.field_attempts || []) as any[]).filter((a) => a.attempt_type === 'VALID' && a.mark_meters != null);
        const best = valid.sort((a, b) => Number(b.mark_meters) - Number(a.mark_meters))[0];
        if (best) { value = Number(best.mark_meters); wind = best.wind_reading != null ? Number(best.wind_reading) : null; }
      } else {
        const t = one(r.track_results);
        if (t && t.status === 'FINISHED' && t.time_seconds != null && Number(t.time_seconds) > 0) {
          value = Number(t.time_seconds);
          wind = t.wind_reading != null ? Number(t.wind_reading) : null;
        }
      }
      if (value == null) continue;
      perfs.push({
        who: team ? `${col?.name || col?.code || 'Relay team'} (relay)` : p?.sslc_name || 'Athlete',
        bib: team ? null : p?.bid_number ?? null,
        college: col?.code || col?.name || null,
        value,
        wind,
      });
    }

    const out: RecordBroken[] = [];
    for (const kind of ['NATIONAL', 'VTU'] as const) {
      const rec = (recs as any[]).find((x) => x.kind === kind);
      if (!rec) continue;
      const old = Number(rec.mark);
      const beat = perfs
        .filter((x) => (lowerIsBetter ? x.value < old : x.value > old))
        .sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value));
      for (const x of beat) {
        out.push({
          kind,
          event: ev?.name || code,
          who: x.who,
          bib: x.bib,
          college: x.college,
          mark: formatRecordMark(category, x.value),
          oldMark: formatRecordMark(category, old),
          oldHolder: rec.holder ?? null,
          oldYear: rec.year ?? null,
          windAssisted: WIND_EVENTS.test(code) && x.wind != null && x.wind > 2 ? x.wind : null,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

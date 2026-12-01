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

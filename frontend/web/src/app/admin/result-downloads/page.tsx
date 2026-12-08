import { requireAdmin } from '@/lib/auth-guard';
import { supabaseAdmin } from '@/lib/supabase';
import { sortEventSheets } from '@/lib/result-sheets';
import AutoRefresh from '@/app/results/AutoRefresh';

/**
 * Result sheet downloads: every final the referee has finished, newest first, with both
 * official sheets one click away:
 *   - Top 8            (first eight places in rank order)
 *   - Top 3 with photo (medal winners: bib, photo, name, USN, college, contact, performance)
 *   - Top 3 with details (the same, plus Chief Guest / Escorted by and the Medal In-charge signature)
 * Both open /admin/results/print, which reads the live results, so a referee correction shows
 * on the next download. The page refreshes itself every 15 seconds.
 */
export const dynamic = 'force-dynamic';

const DONE = ['COMPLETED', 'OFFICIAL'];
const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };
const STATUS: Record<string, string> = {
  SCHEDULED: 'Scheduled',
  CALL_ROOM: 'Call room',
  ON_TRACK: 'Ready',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  OFFICIAL: 'Official',
};
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1rem 1.2rem', marginBottom: '0.8rem' };
const btn: React.CSSProperties = { border: 0, borderRadius: 8, padding: '0.45rem 0.9rem', fontWeight: 700, cursor: 'pointer', background: '#0f172a', color: '#fff', textDecoration: 'none', display: 'inline-block', fontSize: 14 };
const btnLight: React.CSSProperties = { ...btn, background: '#e2e8f0', color: '#0f172a' };
const btnGold: React.CSSProperties = { ...btn, background: '#b45309' };
const btnNavy: React.CSSProperties = { ...btn, background: '#1e3a8a' };

type FinalRow = {
  id: string;
  code: string;
  name: string;
  gender: string;
  category: string;
  when: string | null;
  sections: number;
  done: number;
  status: string;
};

function sheetHref(ev: { code: string; gender: string }, format: 'top8' | 'top3' | 'top3d') {
  const group = ev.gender === 'mixed' ? 'mixed' : ev.gender === 'women' ? 'women' : 'men';
  return `/admin/results/print?group=${group}&format=${format}&event=${encodeURIComponent(ev.code)}`;
}

function istTime(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

async function loadFinals(): Promise<{ finals: FinalRow[]; error: string | null }> {
  const { data, error } = await supabaseAdmin
    .from('heats')
    .select('id, heat_number, status, events!inner(id, code, name, gender, category), schedule_items(scheduled_time)')
    .eq('stage', 'FINAL');
  if (error) return { finals: [], error: error.message };

  const byEvent = new Map<string, FinalRow>();
  for (const h of (data || []) as any[]) {
    const ev = one<any>(h.events);
    if (!ev) continue;
    const when = one<any>(h.schedule_items)?.scheduled_time ?? null;
    const row = byEvent.get(ev.id) || {
      id: ev.id,
      code: ev.code,
      name: ev.name,
      gender: ev.gender,
      category: String(ev.category || ''),
      when,
      sections: 0,
      done: 0,
      status: h.status,
    };
    row.sections += 1;
    if (DONE.includes(h.status)) row.done += 1;
    else row.status = h.status;
    if (when && (!row.when || when < row.when)) row.when = when;
    byEvent.set(ev.id, row);
  }
  return { finals: [...byEvent.values()], error: null };
}

export default async function ResultDownloadsPage() {
  await requireAdmin();
  const { finals, error } = await loadFinals();

  const ready = finals
    .filter((f) => f.done === f.sections)
    .sort((a, b) => (b.when || '').localeCompare(a.when || ''));
  const live = finals.filter((f) => f.done < f.sections && f.status !== 'SCHEDULED');
  const upcoming = finals.filter((f) => f.done < f.sections && f.status === 'SCHEDULED');
  const liveSorted = sortEventSheets(live);

  return (
    <div style={{ maxWidth: 1000 }}>
      <AutoRefresh seconds={15} />
      <h1 style={{ margin: '0 0 0.3rem' }}>📥 Result Sheet Downloads</h1>
      <p style={{ color: '#475569', marginTop: 0 }}>
        A final appears here the moment its referee finishes it in the Officials app (this page refreshes every 15 seconds).
        Each button opens the sheet in a new tab: press <b>Print / Save as PDF</b> and pick &quot;Save as PDF&quot; (it prints A4 landscape).
        Sheets are built from the live results, so a correction shows on the next download.
      </p>

      {error && <div style={{ ...card, borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b' }}>Could not load finals: {error}</div>}

      <div style={{ ...card, background: '#f8fafc' }}>
        <b>All finished finals in one file</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: '0.6rem' }}>
          {(['men', 'women'] as const).map((g) => (
            <span key={g} style={{ display: 'contents' }}>
              <a style={btnLight} href={`/admin/results/print?group=${g}&format=top8`} target="_blank" rel="noopener">{GENDER[g]}: Top 8</a>
              <a style={btnLight} href={`/admin/results/print?group=${g}&format=top3`} target="_blank" rel="noopener">{GENDER[g]}: Top 3 with photo</a>
              <a style={btnLight} href={`/admin/results/print?group=${g}&format=top3d`} target="_blank" rel="noopener">{GENDER[g]}: Top 3 with details</a>
            </span>
          ))}
        </div>
        <div style={{ color: '#64748b', fontSize: 12, marginTop: 6 }}>Men and Women packs both include the 4x400m Mixed Relay.</div>
      </div>

      <h2 style={{ fontSize: 18, margin: '1.2rem 0 0.5rem' }}>Finished finals ({ready.length})</h2>
      {!ready.length && !error && <div style={card}>No final has been finished yet.</div>}
      {ready.map((f) => (
        <div key={f.id} style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <b>{f.name}</b> <span style={{ color: '#64748b' }}>{GENDER[f.gender] || ''}</span>
            <div style={{ color: '#475569', fontSize: 13 }}>
              {f.code} · {istTime(f.when)}
              {f.sections > 1 ? ` · ${f.sections} sections` : ''} · {f.status === 'OFFICIAL' ? 'Official' : 'Completed'}
            </div>
          </div>
          <a style={btn} href={sheetHref(f, 'top8')} target="_blank" rel="noopener">Top 8</a>
          <a style={btnGold} href={sheetHref(f, 'top3')} target="_blank" rel="noopener">Top 3 with photo</a>
          <a style={btnNavy} href={sheetHref(f, 'top3d')} target="_blank" rel="noopener">Top 3 with details</a>
        </div>
      ))}

      {liveSorted.length > 0 && (
        <>
          <h2 style={{ fontSize: 18, margin: '1.2rem 0 0.5rem' }}>Waiting for the referee ({liveSorted.length})</h2>
          {liveSorted.map((f) => (
            <div key={f.id} style={{ ...card, color: '#475569' }}>
              <b style={{ color: '#0f172a' }}>{f.name}</b> {GENDER[f.gender] || ''} · {STATUS[f.status] || f.status}
              {f.sections > 1 ? ` · ${f.done}/${f.sections} sections done` : ''}
            </div>
          ))}
        </>
      )}

      <div style={{ color: '#64748b', fontSize: 13, marginTop: '1rem' }}>{upcoming.length} more finals not started yet.</div>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { Navbar } from '@/components/layout/Navbar';
import { compareToRecord, formatRecordMark, holderLine, markKind, type EventRecord } from '@/lib/records';
import AutoRefresh from './AutoRefresh';
import './results.css';

/**
 * Public live results — every heat / flight a referee has started or finalized in the AURA
 * Officials app, plus the championship standings. Refreshes itself every 15 seconds.
 */
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Live Results · Dr. ACS-AURA 2026',
  description: 'Live results and championship standings — 28th VTU State Level Inter-Collegiate Athletic Meet.',
};

const STAGE: Record<string, string> = { HEATS: 'Heat', SEMI_FINAL: 'Semi-final', FINAL: 'Final', QUALIFYING: 'Qualifying' };
const STAGE_ORDER: Record<string, number> = { FINAL: 0, SEMI_FINAL: 1, HEATS: 2, QUALIFYING: 3 };
const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

function showTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const rest = (sec - m * 60).toFixed(2);
  return m ? `${m}:${rest.padStart(5, '0')}` : rest;
}

type Row = { place: number | null; bib: number | null; name: string; college: string; mark: string; note: string; value?: number | null };

/** Decathlon / Heptathlon: total World Athletics points and place come from the database standings */
function rankCombined(h: any, standings?: Map<string, any>): Row[] {
  const rows = (h.heat_athletes || []).map((a: any) => {
    const p = one<any>(a.profiles);
    const college = one<any>(one<any>(p?.squads)?.colleges);
    const st = standings?.get(a.id);
    const done = (a.combined_results || []).length;
    return {
      place: st?.classified ? (st.rank as number) : null,
      bib: p?.bid_number ?? null,
      name: p?.sslc_name || 'Athlete',
      college: college?.code || '',
      value: st && done && st.classified ? Number(st.total) : null,
      mark: st && done ? `${st.total} pts` : '',
      note: st && !st.classified && done ? 'Not classified' : '',
      order: st?.classified ? st.rank : 999,
    };
  });
  return rows.sort((x: any, y: any) => x.order - y.order || String(x.name).localeCompare(String(y.name))).map((r: any) => ({ place: r.place, bib: r.bib, name: r.name, college: r.college, mark: r.mark, note: r.note, value: r.value }));
}

/** Ranked rows for one heat: times ascending, field best valid mark, vertical best height cleared */
function rankHeat(h: any, combined?: Map<string, any>): Row[] {
  const ev = one<any>(h.events) || {};
  if (ev.category === 'combined') return rankCombined(h, combined);
  const field = String(ev.category || '').startsWith('field');
  const vertical = ev.category === 'field_vertical_jump';
  const rows = (h.heat_athletes || []).map((a: any) => {
    const p = one<any>(a.profiles);
    const team = one<any>(a.relay_teams);
    const college = one<any>(one<any>((p || team)?.squads)?.colleges);
    const base = { bib: p?.bid_number ?? null, name: p?.sslc_name || (college ? `${college.code} relay team` : 'Relay team'), college: college?.code || '' };
    if (vertical) {
      const cleared = (a.vertical_jump_attempts || []).filter((x: any) => x.result === 'O').map((x: any) => Number(x.bar_height_meters));
      const best = cleared.length ? Math.max(...cleared) : null;
      return { ...base, value: best, sortDesc: true, mark: best != null ? `${best.toFixed(2)} m` : (a.vertical_jump_attempts || []).length ? 'NM' : '', note: '' };
    }
    if (field) {
      const marks = (a.field_attempts || []).filter((x: any) => x.attempt_type === 'VALID' && x.mark_meters != null).map((x: any) => Number(x.mark_meters));
      const best = marks.length ? Math.max(...marks) : null;
      return { ...base, value: best, sortDesc: true, mark: best != null ? `${best.toFixed(2)} m` : (a.field_attempts || []).length ? 'NM' : '', note: '' };
    }
    const tr = one<any>(a.track_results);
    const finished = tr?.status === 'FINISHED' && tr.time_seconds != null;
    return { ...base, value: finished ? Number(tr.time_seconds) : null, sortDesc: false, mark: finished ? showTime(Number(tr.time_seconds)) : tr?.status || '', note: tr?.status === 'DQ' ? tr.dq_rule || '' : '' };
  });
  const ranked = rows.filter((r: any) => r.value != null).sort((x: any, y: any) => (x.sortDesc ? y.value - x.value : x.value - y.value));
  const out: Row[] = ranked.map((r: any, i: number) => ({ ...r, place: i > 0 && ranked[i - 1].value === r.value ? null : i + 1 }));
  // Shared places keep the place of the first in the tie
  out.forEach((r, i) => { if (r.place == null && i > 0) r.place = out[i - 1].place; });
  return [...out, ...rows.filter((r: any) => r.value == null).map((r: any) => ({ ...r, place: null }))];
}

/** Decathlon / Heptathlon: every discipline's mark and points per athlete */
function combinedBreakdown(h: any, standings: Map<string, any>, discs: any[]) {
  const ev = one<any>(h.events) || {};
  const ds = discs.filter((d) => String(d.event_code).toUpperCase() === String(ev.code).toUpperCase());
  const rows = (h.heat_athletes || [])
    .map((a: any) => {
      const p = one<any>(a.profiles);
      const st = standings.get(a.id);
      const res = new Map<string, any>((a.combined_results || []).map((r: any) => [r.discipline, r]));
      return {
        order: st?.classified ? st.rank : 999,
        place: st?.classified ? st.rank : null,
        bib: p?.bid_number ?? null,
        name: p?.sslc_name || 'Athlete',
        total: st && (a.combined_results || []).length ? st.total : null,
        cells: ds.map((d) => {
          const r = res.get(d.code);
          if (!r) return '';
          if (r.status === 'FINISHED') return `${d.kind === 'track' ? showTime(Number(r.mark)) : Number(r.mark).toFixed(2)} (${r.points})`;
          return r.status === 'NM' ? 'NM (0)' : r.status;
        }),
      };
    })
    .sort((x: any, y: any) => x.order - y.order || String(x.name).localeCompare(String(y.name)));
  return { ds, rows };
}

async function load() {
  const [heatsRes, standingsRes, recordsRes] = await Promise.all([
    supabaseAdmin
      .from('heats')
      .select(
        `id, stage, heat_number, status, wind_reading,
         events(id, name, code, gender, category),
         heat_athletes(id, lane_number,
           profiles(sslc_name, bid_number, squads(colleges(code, name))),
           relay_teams(squads(colleges(code, name))),
           track_results(time_seconds, status, dq_rule),
           field_attempts(attempt_type, mark_meters),
           vertical_jump_attempts(bar_height_meters, result),
           combined_results(discipline, mark, status, points))`
      )
      .in('status', ['IN_PROGRESS', 'ON_TRACK', 'COMPLETED', 'OFFICIAL']),
    supabaseAdmin.rpc('get_championship_standings'),
    // Records are optional: if the table is not there yet the page simply shows no records
    supabaseAdmin.from('event_records').select('event_code, kind, mark, holder, college, year, meet'),
  ]);
  // Combined events (decathlon / heptathlon): ranked by the database, which applies the tie-break
  const combinedIds = [...new Set(((heatsRes.data || []) as any[]).map((h) => one<any>(h.events)).filter((e) => e?.category === 'combined').map((e) => e.id))];
  const combined = new Map<string, any>();
  await Promise.all(
    combinedIds.map(async (id) => {
      const { data } = await supabaseAdmin.rpc('compute_combined_standings', { p_event_id: id });
      for (const r of (data as any)?.standings || []) combined.set(r.heat_athlete_id, r);
    })
  );
  const discs = combinedIds.length ? (await supabaseAdmin.from('combined_disciplines').select('event_code, seq, code, name, day, kind').order('seq')).data || [] : [];
  return { heats: heatsRes.data || [], standings: (standingsRes.data || {}) as any, combined: [...combined.entries()], discs, records: (recordsRes.error ? [] : recordsRes.data || []) as EventRecord[], error: heatsRes.error?.message || null };
}

// Every spectator's tab re-renders this page every 15 s. During the meet that is hundreds of
// viewers, so the (heavy) results read is shared: one database read per 10 s for everyone.
const loadShared = unstable_cache(load, ['public-results-v2'], { revalidate: 10 });

export default async function ResultsPage() {
  const { heats, standings, combined, discs, records, error } = await loadShared();
  const recordsByEvent = new Map<string, { VTU?: EventRecord; NATIONAL?: EventRecord }>();
  for (const r of records) recordsByEvent.set(r.event_code, { ...recordsByEvent.get(r.event_code), [r.kind]: r });
  const combinedById = new Map<string, any>(combined as [string, any][]);
  const allDiscs = (discs || []) as any[];

  // Group heats by event; finals first, then by event name
  const byEvent = new Map<string, { ev: any; heats: any[] }>();
  for (const h of heats as any[]) {
    const ev = one<any>(h.events);
    if (!ev) continue;
    const g = byEvent.get(ev.id) || { ev, heats: [] };
    g.heats.push(h);
    byEvent.set(ev.id, g);
  }
  const events = [...byEvent.values()]
    .map((g) => ({ ...g, heats: g.heats.sort((a, b) => (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9) || a.heat_number - b.heat_number) }))
    .sort((a, b) => (STAGE_ORDER[a.heats[0].stage] ?? 9) - (STAGE_ORDER[b.heats[0].stage] ?? 9) || a.ev.name.localeCompare(b.ev.name));

  const tables: { key: string; title: string }[] = [
    { key: 'combined', title: 'Overall Championship' },
    { key: 'mens', title: "Men's Team" },
    { key: 'womens', title: "Women's Team" },
  ];

  return (
    <div className="results-page">
      <Navbar />
      <AutoRefresh seconds={15} />
      <main className="results-main">
        <header className="results-head">
          <p className="results-kicker">28th VTU State Level Inter-Collegiate Athletic Meet · Dr. ACS-AURA 2026</p>
          <h1>Live Results</h1>
          <p className="results-sub">Published by the referees the moment each heat is finalized. This page updates every 15 seconds.</p>
        </header>

        {error && <p className="results-empty">Results are not available right now. Please try again shortly.</p>}

        <section className="results-standings" aria-label="Championship standings">
          {tables.map((t) => {
            const rows = (standings?.[t.key] || []) as any[];
            return (
              <div key={t.key} className="results-card">
                <h2>{t.title}</h2>
                {rows.length ? (
                  <table className="results-table">
                    <thead>
                      <tr><th>#</th><th>College</th><th title="Gold">🥇</th><th title="Silver">🥈</th><th title="Bronze">🥉</th><th>Pts</th></tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 10).map((r) => (
                        <tr key={r.college_id}>
                          <td>{r.rank}</td>
                          <td className="results-left" title={r.college_name}>{r.college_code}</td>
                          <td>{r.golds}</td><td>{r.silvers}</td><td>{r.bronzes}</td>
                          <td className="results-strong">{Number(r.total_points)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="results-empty">No points yet.</p>
                )}
              </div>
            );
          })}
        </section>

        {events.length === 0 && !error && <p className="results-empty">No results yet — they appear here as soon as the first heat is run.</p>}

        <section className="results-events">
          {events.map(({ ev, heats: hs }) => (
            <article key={ev.id} className="results-card results-event">
              <h2>
                {ev.name} {GENDER[ev.gender] ? <span className="results-tag">{GENDER[ev.gender]}</span> : null}
              </h2>
              {(() => {
                const rec = recordsByEvent.get(ev.code);
                const mk = markKind(ev.category);
                if (!rec?.VTU && !rec?.NATIONAL) return null;
                return (
                  <p className="results-records">
                    {rec.NATIONAL && <span><b>National Record:</b> {formatRecordMark(mk, Number(rec.NATIONAL.mark))} <em>{holderLine(rec.NATIONAL)}</em></span>}
                    {rec.VTU && <span><b>VTU Record:</b> {formatRecordMark(mk, Number(rec.VTU.mark))} <em>{holderLine(rec.VTU)}</em></span>}
                  </p>
                );
              })()}
              {hs.map((h) => {
                const rows = rankHeat(h, combinedById);
                const recs = recordsByEvent.get(ev.code);
                const mk = markKind(ev.category);
                const live = !['COMPLETED', 'OFFICIAL'].includes(h.status);
                return (
                  <div key={h.id} className="results-heat">
                    <h3>
                      {STAGE[h.stage] || h.stage}
                      {!(h.stage === 'FINAL' && h.heat_number === 1 && hs.filter((x) => x.stage === 'FINAL').length === 1) ? ` ${h.heat_number}` : ''}
                      <span className={live ? 'results-live' : 'results-final'}>{live ? 'LIVE' : 'FINAL RESULT'}</span>
                    </h3>
                    <table className="results-table">
                      <thead>
                        <tr><th>Pos</th><th>Bib</th><th className="results-left">Name</th><th>College</th><th>Result</th></tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={i} className={(h.stage === 'FINAL' || ev.category === 'combined') && !live && r.place && r.place <= 3 ? `results-medal results-medal-${r.place}` : ''}>
                            <td>{r.place ?? '—'}</td>
                            <td>{r.bib ?? ''}</td>
                            <td className="results-left">{r.name}</td>
                            <td>{r.college}</td>
                            <td className="results-strong" title={r.note || undefined}>
                              {r.mark}{r.note ? ` (${r.note})` : ''}
                              {(() => {
                                const nat = compareToRecord(mk, r.value, recs?.NATIONAL ? Number(recs.NATIONAL.mark) : null);
                                const vtu = compareToRecord(mk, r.value, recs?.VTU ? Number(recs.VTU.mark) : null);
                                if (nat) return <span className="results-rec">{nat === 'BROKEN' ? 'NEW NR' : 'EQUALS NR'}</span>;
                                if (vtu) return <span className="results-rec">{vtu === 'BROKEN' ? 'NEW VTU RECORD' : 'EQUALS VTU RECORD'}</span>;
                                return null;
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {ev.category === 'combined' && (() => {
                      const { ds, rows: br } = combinedBreakdown(h, combinedById, allDiscs);
                      if (!ds.length || !br.some((r: any) => r.total != null)) return null;
                      return (
                        <div style={{ overflowX: 'auto', marginTop: 8 }}>
                          <table className="results-table">
                            <thead>
                              <tr><th>Pos</th><th className="results-left">Name</th>{ds.map((d: any) => <th key={d.code} title={`${d.name} · day ${d.day}`}>{d.code}</th>)}<th>Total</th></tr>
                            </thead>
                            <tbody>
                              {br.map((r: any, k: number) => (
                                <tr key={k}>
                                  <td>{r.place ?? '—'}</td>
                                  <td className="results-left">{r.name}</td>
                                  {r.cells.map((c: string, n: number) => <td key={n}>{c}</td>)}
                                  <td className="results-strong">{r.total ?? ''}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <p style={{ fontSize: 12, color: '#64748b', margin: '4px 0 0' }}>Each cell: mark (World Athletics points). NM = no valid mark. NC = not classified.</p>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </article>
          ))}
        </section>

        <p className="results-foot"><Link href="/">← Back to the championship home page</Link></p>
      </main>
    </div>
  );
}

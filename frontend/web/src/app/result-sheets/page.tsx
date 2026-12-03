import type { Metadata } from 'next';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import AutoRefresh from '../results/AutoRefresh';
import PrintButton from './PrintButton';
import './sheets.css';

/**
 * Paper result sheets (the second record next to the officials app).
 *
 * Public, no login: the moment the call room closes a heat, its sheet is here, ready to print.
 * It holds only what a start list shows (serial no / lane, bib, name) and empty boxes for the
 * marks, laid out like the officials app. Athletes the call room did not mark present are left
 * off (their bibs are listed as DNS at the bottom).
 *
 * If the paper and the app differ, the signed paper wins and the app is corrected.
 */
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Result Sheets · Dr. ACS-AURA 2026',
  robots: { index: false, follow: false },
};

const STAGE: Record<string, string> = { HEATS: 'Heat', SEMI_FINAL: 'Semi-final', FINAL: 'Final', QUALIFYING: 'Qualifying' };
const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };
const STATUS: Record<string, string> = { CALL_ROOM: 'Call room open', ON_TRACK: 'Ready', IN_PROGRESS: 'In progress', COMPLETED: 'Completed', OFFICIAL: 'Official' };
const LANED = ['track_sprint', 'track_hurdles', 'relay'];
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

const ist = (iso: string | null | undefined, withDate = false) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        ...(withDate ? { day: '2-digit', month: 'short' } : {}),
      })
    : '';
const istDay = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short' });

/** "Men" only when the event name does not already say it */
function genderSuffix(ev: any, sep: string) {
  const g = GENDER[ev.gender];
  return g && !new RegExp(`\\b${g}\\b`, 'i').test(ev.name || '') ? `${sep}${g}` : '';
}
/** "Final" for the single final, "Heat 2" / "Semi-final 1" otherwise */
function stageLabel(h: any) {
  return h.stage === 'FINAL' && h.heat_number === 1 ? 'Final' : `${STAGE[h.stage] || h.stage} ${h.heat_number}`;
}
function heatTitle(h: any) {
  const ev = one<any>(h.events) || {};
  return `${ev.name || 'Event'}${genderSuffix(ev, ' · ')} · ${stageLabel(h)}`;
}

/** Wind is measured for 100 m / 200 m / sprint hurdles (per heat); LJ / TJ have it per attempt */
function needsHeatWind(code: string) {
  return /^(100M|200M|100H|110H)/i.test(code);
}

// ---------------------------------------------------------------------------------------------
// List: every heat whose call room has closed (newest first), and the ones still in the call room
// ---------------------------------------------------------------------------------------------

const loadList = unstable_cache(
  async () => {
    const { data, error } = await supabaseAdmin
      .from('heats')
      .select('id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, events(name, code, gender), schedule_items(scheduled_time)')
      .or('call_room_closed_at.not.is.null,status.eq.CALL_ROOM')
      .order('call_room_closed_at', { ascending: false, nullsFirst: true })
      .limit(500);
    return { heats: (data || []) as any[], error: error?.message || null };
  },
  ['result-sheets-list-v1'],
  { revalidate: 10 }
);

async function SheetList() {
  const { heats, error } = await loadList();
  const waiting = heats.filter((h) => !h.call_room_closed_at);
  const ready = heats.filter((h) => h.call_room_closed_at);
  const days = new Map<string, any[]>();
  for (const h of ready) {
    const d = istDay(h.call_room_closed_at);
    days.set(d, [...(days.get(d) || []), h]);
  }

  return (
    <main className="rs-list">
      <AutoRefresh seconds={15} />
      <header className="rs-list-head">
        <p className="rs-kicker">Dr. ACS-AURA 2026 · 28th VTU Inter-Collegiate Athletic Meet</p>
        <h1>Result Sheets</h1>
        <p>
          A sheet appears here the moment the call room closes. Print it, write the results by hand, and get it signed.
          If the paper and the app differ, <b>the signed paper wins</b> and the app is corrected. This page refreshes every 15 seconds.
        </p>
      </header>

      {error && <p className="rs-empty">Sheets are not available right now. Try again in a moment.</p>}

      {waiting.length > 0 && (
        <section className="rs-group">
          <h2>Call room open — sheet not ready yet</h2>
          <ul className="rs-items">
            {waiting.map((h) => (
              <li key={h.id} className="rs-item rs-item-wait">
                <span className="rs-item-title">{heatTitle(h)}</span>
                <span className="rs-item-meta">opened {ist(h.call_room_opened_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ready.length === 0 && !error && <p className="rs-empty">No call room has closed yet.</p>}

      {[...days.entries()].map(([day, hs]) => (
        <section key={day} className="rs-group">
          <h2>{day}</h2>
          <ul className="rs-items">
            {hs.map((h) => (
              <li key={h.id}>
                <Link href={`/result-sheets?heat=${h.id}`} className="rs-item">
                  <span className="rs-item-title">{heatTitle(h)}</span>
                  <span className="rs-item-meta">
                    call room closed {ist(h.call_room_closed_at)} · {STATUS[h.status] || h.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

// ---------------------------------------------------------------------------------------------
// One heat's printable sheet
// ---------------------------------------------------------------------------------------------

type Entry = { sl: number; bib: number | null; name: string; legs?: { leg: number; name: string; bib: number | null }[] };

async function loadHeat(heatId: string) {
  const { data: h, error } = await supabaseAdmin
    .from('heats')
    .select(
      `id, stage, heat_number, status, call_room_closed_at,
       events(id, name, code, gender, category),
       schedule_items(scheduled_time),
       heat_athletes(id, lane_number, call_room_reported,
         profiles(sslc_name, bid_number),
         relay_teams(squads(colleges(code)), relay_members(leg_order, is_reserve, profiles(sslc_name, bid_number))),
         call_room_inspections(reported_status))`
    )
    .eq('id', heatId)
    .maybeSingle();
  if (error || !h) return { heat: null as any, maxRounds: 6, discs: [] as any[] };

  const ev = one<any>((h as any).events) || {};
  let maxRounds = 6;
  if (h.stage === 'HEATS') maxRounds = 3;
  else if (h.stage === 'FINAL') {
    // Same rule as the officials app: a final after qualifying heats has 3 trials
    const { count } = await supabaseAdmin.from('heats').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).eq('stage', 'HEATS');
    maxRounds = (count || 0) > 0 ? 3 : 6;
  }
  const discs =
    ev.category === 'combined'
      ? (await supabaseAdmin.from('combined_disciplines').select('seq, code, name, day').eq('event_code', ev.code).order('seq')).data || []
      : [];
  return { heat: h as any, maxRounds, discs };
}

function Sheet({ heat, maxRounds, discs }: { heat: any; maxRounds: number; discs: any[] }) {
  const ev = one<any>(heat.events) || {};
  const cat = String(ev.category || '');
  const laned = LANED.includes(cat) || /^800M/i.test(ev.code || '');
  const relay = cat === 'relay';
  const field = cat.startsWith('field');
  const vertical = cat === 'field_vertical_jump';
  const hJump = cat === 'field_horizontal_jump';
  const combined = cat === 'combined';
  const landscape = field || combined;

  const all = ((heat.heat_athletes || []) as any[]).sort((a, b) => a.lane_number - b.lane_number);
  const statusOf = (a: any) => one<any>(a.call_room_inspections)?.reported_status || (a.call_room_reported ? 'REPORTED' : null);
  const present = all.filter((a) => statusOf(a) === 'REPORTED');
  const absent = all.filter((a) => statusOf(a) !== 'REPORTED');

  const label = (a: any) => {
    const p = one<any>(a.profiles);
    if (p) return { bib: p.bid_number ?? null, name: p.sslc_name || 'Athlete' };
    const team = one<any>(a.relay_teams);
    const code = one<any>(one<any>(team?.squads)?.colleges)?.code;
    return { bib: null, name: code ? `${code} relay team` : 'Relay team' };
  };

  const rows: Entry[] = present.map((a, i) => {
    const base = { sl: laned ? a.lane_number : i + 1, ...label(a) };
    if (!relay) return base;
    const team = one<any>(a.relay_teams);
    const legs = ((team?.relay_members || []) as any[])
      .filter((m) => !m.is_reserve && m.leg_order)
      .sort((x, y) => x.leg_order - y.leg_order)
      .map((m) => ({ leg: m.leg_order, name: one<any>(m.profiles)?.sslc_name || '', bib: one<any>(m.profiles)?.bid_number ?? null }));
    return { ...base, legs };
  });
  const absentText = absent
    .map((a) => {
      const l = label(a);
      return `${l.bib ?? l.name} (${statusOf(a) || 'DNS'})`;
    })
    .join(', ');

  const sched = one<any>(heat.schedule_items)?.scheduled_time?.slice(0, 5);
  const blank = <td className="rs-write" />;
  const heights = Array.from({ length: 12 });

  return (
    <main className={`rs-sheet ${landscape ? 'rs-landscape' : ''}`}>
      <style>{`@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }`}</style>
      <div className="rs-toolbar">
        <Link href="/result-sheets">← All sheets</Link>
        <PrintButton />
      </div>

      <header className="rs-head">
        <p className="rs-kicker">Dr. ACS-AURA 2026 · 28th VTU Inter-Collegiate State Level Athletic Meet · Result Sheet</p>
        <h1>
          {ev.name}
          {genderSuffix(ev, ' — ')}
        </h1>
        <div className="rs-meta">
          <span><b>{stageLabel(heat)}</b></span>
          {sched && <span>Scheduled {sched}</span>}
          <span>Call room closed {ist(heat.call_room_closed_at, true)}</span>
          <span>Start time ________</span>
          {needsHeatWind(ev.code || '') && <span>Wind ______ m/s</span>}
          <span>Printed {ist(new Date().toISOString(), true)}</span>
        </div>
      </header>

      <table className="rs-table">
        <thead>
          {vertical ? (
            <>
              <tr>
                <th rowSpan={2}>Order</th>
                <th rowSpan={2}>Bib</th>
                <th rowSpan={2} className="rs-left">Name</th>
                <th colSpan={heights.length}>Bar height (m) → write O / X / – for each attempt</th>
                <th rowSpan={2}>Best</th>
                <th rowSpan={2}>Place</th>
              </tr>
              <tr>{heights.map((_, i) => <th key={i} className="rs-height" />)}</tr>
            </>
          ) : (
            <tr>
              <th>{laned ? 'Lane' : field ? 'Order' : 'Sl No'}</th>
              {!relay && <th>Bib</th>}
              <th className="rs-left">{relay ? 'Team / Runners' : 'Name'}</th>
              {field && Array.from({ length: maxRounds }).map((_, i) => <th key={i}>Trial {i + 1}{hJump ? <small> mark / wind</small> : null}</th>)}
              {field && <th>Best</th>}
              {combined && discs.map((d: any) => <th key={d.code} title={d.name}>{d.code}</th>)}
              {combined && <th>Total pts</th>}
              {!field && !combined && <th>Time</th>}
              <th>Place</th>
            </tr>
          )}
        </thead>
        <tbody>
          {rows.map((r, i) =>
            vertical ? (
              <tr key={i}>
                <td>{r.sl}</td>
                <td className="rs-bib">{r.bib ?? ''}</td>
                <td className="rs-left rs-name">{r.name}</td>
                {heights.map((_, k) => <td key={k} className="rs-write rs-cell-hj" />)}
                {blank}
                {blank}
              </tr>
            ) : (
              <tr key={i} className={relay ? 'rs-relay' : ''}>
                <td>{r.sl}</td>
                {!relay && <td className="rs-bib">{r.bib ?? ''}</td>}
                <td className="rs-left rs-name">
                  {r.name}
                  {relay && (
                    <ol className="rs-legs">
                      {[1, 2, 3, 4].map((leg) => {
                        const m = r.legs?.find((x) => x.leg === leg);
                        return <li key={leg}>{m ? `${m.bib ?? ''} ${m.name}` : '______________________'}</li>;
                      })}
                    </ol>
                  )}
                </td>
                {field && Array.from({ length: maxRounds }).map((_, k) => <td key={k} className={`rs-write ${hJump ? 'rs-cell-wind' : ''}`} />)}
                {field && blank}
                {combined && discs.map((d: any) => <td key={d.code} className="rs-write" />)}
                {combined && blank}
                {!field && !combined && blank}
                {blank}
              </tr>
            )
          )}
          {rows.length === 0 && (
            <tr><td colSpan={30} className="rs-empty">No athlete was marked present in the call room.</td></tr>
          )}
        </tbody>
      </table>

      <section className="rs-foot">
        <p><b>Not competing (call room):</b> {absentText || 'none'}</p>
        <p className="rs-check">
          Checked against the officials app: ☐ Matches &nbsp;&nbsp; ☐ Differs — app corrected (paper is the official record)
        </p>
        <div className="rs-signs">
          {['Recorder', 'Chief Judge', 'Referee'].map((t) => (
            <div key={t} className="rs-sign">
              <div className="rs-sign-line" />
              <span>{t} — name, signature &amp; time</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export default async function ResultSheetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const heatId = typeof sp.heat === 'string' ? sp.heat : '';
  if (!heatId) return <SheetList />;

  if (!/^[0-9a-f-]{36}$/i.test(heatId)) return <NotReady text="This sheet link is not valid." />;
  const { heat, maxRounds, discs } = await loadHeat(heatId);
  if (!heat) return <NotReady text="Sheet not found." />;
  if (!heat.call_room_closed_at) return <NotReady text="The call room for this heat has not closed yet. The sheet appears the moment it closes." refresh />;
  return <Sheet heat={heat} maxRounds={maxRounds} discs={discs} />;
}

function NotReady({ text, refresh }: { text: string; refresh?: boolean }) {
  return (
    <main className="rs-list">
      {refresh && <AutoRefresh seconds={10} />}
      <p className="rs-empty">{text}</p>
      <p className="rs-empty"><Link href="/result-sheets">← All sheets</Link></p>
    </main>
  );
}

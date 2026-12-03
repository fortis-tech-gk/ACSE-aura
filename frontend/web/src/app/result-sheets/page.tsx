import type { Metadata } from 'next';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { Navbar } from '@/components/layout/Navbar';
import AutoRefresh from '../results/AutoRefresh';
import PrintButton from './PrintButton';
import type { EventRecord } from '@/lib/records';
import { ScoreSheet, SCORE_SHEET_CSS, sheetKindOf, type SheetAthlete, type SheetDiscipline, type SheetEvent } from '@/components/score-sheet/ScoreSheet';
import './sheets.css';

/**
 * Paper result sheets (the second record next to the officials app).
 *
 * Public, no login: the moment the call room closes a heat, its sheet is here, ready to print.
 * Same official layout as the blank sheets on /admin/score-sheets (shared ScoreSheet component),
 * filled with only what a start list shows (lane / S.N., bib, name: no college) and the round
 * highlighted. Athletes the call room did not mark present are left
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
    <>
    <Navbar />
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
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// One heat's printable sheet
// ---------------------------------------------------------------------------------------------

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
  if (error || !h) return null;

  const ev = one<any>((h as any).events) || {};
  let trials: 3 | 6 = 6;
  if (h.stage === 'HEATS') trials = 3;
  else if (h.stage === 'FINAL') {
    // Same rule as the officials app: a final after qualifying heats has 3 trials
    const { count } = await supabaseAdmin.from('heats').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).eq('stage', 'HEATS');
    trials = (count || 0) > 0 ? 3 : 6;
  }
  const [discs, recs] = await Promise.all([
    ev.category === 'combined'
      ? supabaseAdmin.from('combined_disciplines').select('event_code, seq, code, name, day, kind').eq('event_code', ev.code).order('seq')
      : Promise.resolve({ data: [] as any[] }),
    supabaseAdmin.from('event_records').select('event_code, kind, mark, holder, college, year, meet').eq('event_code', ev.code),
  ]);
  return { heat: h as any, trials, discs: (discs.data || []) as SheetDiscipline[], records: ((recs as any).error ? [] : (recs as any).data || []) as EventRecord[] };
}

function Sheet({ heat, trials, discs, records }: { heat: any; trials: 3 | 6; discs: SheetDiscipline[]; records: EventRecord[] }) {
  const ev = one<any>(heat.events) || {};
  const cat = String(ev.category || '');
  const kind = sheetKindOf(cat);
  const laned = LANED.includes(cat) || /^800M/i.test(ev.code || '');

  const all = ((heat.heat_athletes || []) as any[]).sort((a, b) => a.lane_number - b.lane_number);
  const statusOf = (a: any) => one<any>(a.call_room_inspections)?.reported_status || (a.call_room_reported ? 'REPORTED' : null);
  const present = all.filter((a) => statusOf(a) === 'REPORTED');
  const absent = all.filter((a) => statusOf(a) !== 'REPORTED');

  const label = (a: any) => {
    const p = one<any>(a.profiles);
    if (p) return { bib: p.bid_number ?? null, name: p.sslc_name || 'Athlete' };
    const team = one<any>(a.relay_teams);
    const code = one<any>(one<any>(team?.squads)?.colleges)?.code;
    return { bib: null, name: code ? `${code} RELAY TEAM` : 'RELAY TEAM' };
  };

  const athletes: SheetAthlete[] = present.map((a, i) => {
    const row: SheetAthlete = { sl: kind === 'track' && laned ? a.lane_number : i + 1, ...label(a) };
    const team = one<any>(a.relay_teams);
    if (!team) return row;
    const legs = ((team.relay_members || []) as any[])
      .filter((m) => !m.is_reserve && m.leg_order)
      .sort((x, y) => x.leg_order - y.leg_order)
      .map((m) => `${one<any>(m.profiles)?.bid_number ?? ''} ${one<any>(m.profiles)?.sslc_name || ''}`.trim());
    return { ...row, legs: legs.length ? legs : ['________________', '________________', '________________', '________________'] };
  });
  const absentNote = absent
    .map((a) => {
      const l = label(a);
      return `${l.bib ?? l.name} (${statusOf(a) || 'DNS'})`;
    })
    .join(', ');

  const date = heat.call_room_closed_at
    ? new Date(heat.call_room_closed_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';
  const time = one<any>(heat.schedule_items)?.scheduled_time?.slice(0, 5) || '';
  const e: SheetEvent = { id: ev.id, code: ev.code || '', name: ev.name || '', gender: ev.gender, category: ev.category };
  const pages: (number | undefined)[] = kind === 'combined' ? [...new Set(discs.map((d) => d.day))] : [undefined];

  return (
    <main className="rs-sheet-page">
      <div className="rs-toolbar">
        <Link href="/result-sheets">← All sheets</Link>
        <span className="rs-printed">Printed {ist(new Date().toISOString(), true)}</span>
        <PrintButton />
      </div>
      {pages.map((day) => (
        <ScoreSheet
          key={day ?? 0}
          e={e}
          kind={kind}
          discs={discs}
          onlyDay={day}
          trials={trials}
          records={records}
          athletes={athletes}
          showCollege={false}
          round={{ stage: heat.stage, heatNumber: heat.heat_number }}
          date={date}
          time={time}
          laned={laned}
          absentNote={absentNote || undefined}
        />
      ))}
      {athletes.length === 0 && <p className="rs-empty">No athlete was marked present in the call room.</p>}
      <style>{`
        ${SCORE_SHEET_CSS}
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          .bs-sheet { border: 0; margin: 0; padding: 0; break-after: page; }
          .bs-sheet:last-of-type { break-after: auto; }
        }
      `}</style>
    </main>
  );
}

export default async function ResultSheetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const heatId = typeof sp.heat === 'string' ? sp.heat : '';
  if (!heatId) return <SheetList />;

  if (!/^[0-9a-f-]{36}$/i.test(heatId)) return <NotReady text="This sheet link is not valid." />;
  const loaded = await loadHeat(heatId);
  if (!loaded) return <NotReady text="Sheet not found." />;
  if (!loaded.heat.call_room_closed_at) return <NotReady text="The call room for this heat has not closed yet. The sheet appears the moment it closes." refresh />;
  return <Sheet {...loaded} />;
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

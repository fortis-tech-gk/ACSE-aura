import type React from 'react';
import { mqsFor } from '@/lib/mqs';
import { formatRecordMark, holderLine, markKind, type EventRecord } from '@/lib/records';

/**
 * The official referee score sheet (AFI layout), shared by:
 *   - /admin/score-sheets: blank sheets for paper backup (empty rows, college column)
 *   - /result-sheets: the public sheet for one heat, filled with the athletes the call room
 *     marked present (no college), and the heat / semi-final / final it is for highlighted
 * Keep one layout: change it here and both pages follow.
 */

export type SheetEvent = { id: string; code: string; name: string; gender: string | null; category: string | null };
export type SheetKind = 'track' | 'field' | 'vertical' | 'combined';
export type SheetDiscipline = { event_code: string; seq: number; code: string; name: string; day: number; kind: string };
/** One pre-filled row. Track: `sl` is the lane. Relay: `name` is the team, `legs` its runners. */
export type SheetAthlete = { sl: number; bib: number | null; name: string; college?: string; legs?: string[] };
/** Which round this sheet is for (filled sheets only) */
export type SheetRound = { stage: string; heatNumber: number };

const MEET = {
  name: 'Dr. ACS-AURA 2026',
  subtitle: '28th VTU State Level Inter-Collegiate Athletic Meet',
  dates: '7–10 December 2026',
  venue: 'Dr. ACS College of Engineering, Bengaluru',
};
const GROUP: Record<string, string> = { men: 'MEN', women: 'WOMEN', mixed: 'MIXED' };

export function sheetKindOf(category: string | null | undefined): SheetKind {
  const c = category || '';
  if (c === 'combined') return 'combined';
  if (c === 'field_vertical_jump') return 'vertical';
  if (c.startsWith('field_')) return 'field';
  return 'track';
}

/** HEAT No. / SEMI-FINAL / FINAL: the round of this sheet in black, the others greyed and struck */
function RoundCell({ round, stageable }: { round?: SheetRound; stageable: boolean }) {
  if (!round) return <div className="v">{stageable ? 'HEAT ___ / SEMI-FINAL / FINAL' : 'FINAL'}</div>;
  const isHeat = round.stage === 'HEATS' || round.stage === 'QUALIFYING';
  const parts = [
    { on: isHeat, text: isHeat ? `HEAT ${round.heatNumber}` : 'HEAT ___' },
    { on: round.stage === 'SEMI_FINAL', text: round.stage === 'SEMI_FINAL' ? `SEMI-FINAL ${round.heatNumber}` : 'SEMI-FINAL' },
    { on: round.stage === 'FINAL', text: round.stage === 'FINAL' && round.heatNumber > 1 ? `FINAL ${round.heatNumber}` : 'FINAL' },
  ];
  return (
    <div className="v">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="rd-sep"> / </span>}
          <span className={p.on ? 'rd-on' : 'rd-off'}>{p.text}</span>
        </span>
      ))}
    </div>
  );
}

function Info({ e, stageable, records, round, date, time }: { e: SheetEvent; stageable: boolean; records: EventRecord[]; round?: SheetRound; date?: string; time?: string }) {
  const mqs = mqsFor(e.code);
  const kind = markKind(e.category);
  const rec = (k: 'VTU' | 'NATIONAL') => {
    const r = records.find((x) => x.event_code.toUpperCase() === e.code.toUpperCase() && x.kind === k);
    return r ? `${formatRecordMark(kind, Number(r.mark))}${holderLine(r) ? ' · ' + holderLine(r) : ''}` : null;
  };
  const vtu = rec('VTU'), nat = rec('NATIONAL');
  return (
    <table className="bs-info">
      <tbody>
        <tr>
          <td><div className="k">EVENT No.</div><div className="v">{e.code}</div></td>
          <td><div className="k">EVENT</div><div className="v">{e.name.toUpperCase()}</div></td>
          <td><div className="k">DATE</div><div className="v">{date || ' '}</div></td>
          <td><div className="k">GROUP</div><div className="v">{GROUP[e.gender || ''] || ''}</div></td>
          <td><div className="k">TIME Hrs.</div><div className="v">{time || ' '}</div></td>
          <td>
            <div className="k">HEAT No. / SEMI-FINAL / FINAL</div>
            <RoundCell round={round} stageable={stageable} />
          </td>
          {(mqs || vtu || nat) && (
            <td style={{ width: '30%' }}>
              {mqs && <div className="k">MINIMUM QUALIFYING STANDARD <b className="rv">{mqs.mqs}</b></div>}
              {vtu && <div className="k">VTU RECORD <b className="rv">{vtu}</b></div>}
              {nat && <div className="k">NATIONAL RECORD <b className="rv">{nat}</b></div>}
            </td>
          )}
        </tr>
      </tbody>
    </table>
  );
}

type Cell = { v: React.ReactNode; left?: boolean };

/** Body rows: pre-filled athletes, or `n` empty numbered rows. `lead` = the filled cells after S.N. */
function Rows({ athletes, n, cols, lead }: { athletes?: SheetAthlete[]; n: number; cols: number; lead: (a: SheetAthlete) => Cell[] }) {
  if (athletes) {
    return (
      <>
        {athletes.map((a, i) => {
          const cells = lead(a);
          return (
            <tr key={i} className="filled">
              <td>{a.sl}</td>
              {cells.map((c, j) => <td key={`l${j}`} className={c.left ? 'fill fill-left' : 'fill'}>{c.v}</td>)}
              {Array.from({ length: cols - 1 - cells.length }, (_, j) => <td key={j} />)}
            </tr>
          );
        })}
      </>
    );
  }
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <tr key={i}>
          <td>{i + 1}</td>
          {Array.from({ length: cols - 1 }, (_, j) => <td key={j} />)}
        </tr>
      ))}
    </>
  );
}

export function ScoreSheet({
  e,
  kind,
  rows = 8,
  discs,
  onlyDay,
  trials = 6,
  records,
  athletes,
  showCollege = true,
  round,
  date,
  time,
  laned = true,
  absentNote,
}: {
  e: SheetEvent;
  kind: SheetKind;
  rows?: number;
  discs: SheetDiscipline[];
  onlyDay?: number;
  trials?: 3 | 6;
  records: EventRecord[];
  athletes?: SheetAthlete[];
  showCollege?: boolean;
  round?: SheetRound;
  date?: string;
  time?: string;
  /** Track: lanes (sprints, hurdles, relays, 800 m) or a running number (distance, road) */
  laned?: boolean;
  /** Filled sheets: who the call room did not let through (DNS / scratched) */
  absentNote?: string;
}) {
  const allDays = [...new Set(discs.map((d) => d.day))];
  const days = onlyDay ? [onlyDay] : allDays;
  const title = kind === 'combined' ? `REPORT of REFEREE  *  ${e.name.toUpperCase()}` : kind === 'track' ? 'REPORT of REFEREE TRACK' : kind === 'field' ? '* DISTANCE SCORE CARD *' : `RESULT CARD  *  ${e.code.startsWith('PV') ? 'POLE VAULT' : 'HIGH JUMP'}`;
  const sigs = kind === 'vertical' ? ['REFEREE', 'JUDGES'] : ['REFEREE', 'CHIEF JUDGE'];
  const col = showCollege ? 1 : 0;
  const nameCell = (a: SheetAthlete) =>
    a.legs?.length ? (
      <>
        <b>{a.name}</b>
        <div className="legs">{a.legs.map((l, i) => <span key={i}>{i + 1}. {l}</span>)}</div>
      </>
    ) : (
      a.name
    );
  // Filled cells after S.N., in each layout's column order
  const name = (a: SheetAthlete): Cell => ({ v: nameCell(a), left: true });
  const bib = (a: SheetAthlete): Cell => ({ v: a.bib ?? '' });
  const college = (a: SheetAthlete): Cell[] => (showCollege ? [{ v: a.college || '' }] : []);
  const trackLead = (a: SheetAthlete) => [bib(a), name(a), ...college(a)];
  const fieldLead = (a: SheetAthlete) => [name(a), bib(a), ...college(a)];

  return (
    <section className="bs-sheet">
      <div className="fed">ATHLETICS FEDERATION OF INDIA</div>
      <div className="meta">
        <div><b>Event Name:</b> {MEET.subtitle} ({MEET.name})</div>
        <div><b>Venue &amp; Date:</b> {MEET.venue} · {MEET.dates}</div>
        <div><b>Organised by:</b> Visvesvaraya Technological University, Belagavi</div>
      </div>
      <div className="banner">{title}</div>
      <Info e={e} stageable={kind === 'track'} records={records} round={round} date={date} time={time} />

      {kind === 'track' && (
        <table className="bs-grid">
          <thead>
            <tr>
              <th style={{ width: 54 }}>{laned ? 'LANE No.' : 'S.N.'}</th><th style={{ width: 70 }}>BIB No.</th><th>NAME of the ATHLETES</th>
              {showCollege && <th style={{ width: 110 }}>UNIT<div className="sub">College</div></th>}
              <th style={{ width: 150 }}>PERFORMANCE<div className="sub">Time</div></th>
              <th style={{ width: 80 }}>POSITION</th>
              <th style={{ width: 170 }}>REMARKS<div className="sub">DQ rule</div></th>
            </tr>
          </thead>
          <tbody><Rows athletes={athletes} n={rows} cols={6 + col} lead={trackLead} /></tbody>
        </table>
      )}

      {kind === 'field' && trials === 3 && (
        <table className="bs-grid">
          <thead>
            <tr>
              <th colSpan={3 + col} /><th colSpan={3}>TRIALS</th><th colSpan={2} />
            </tr>
            <tr>
              <th>S.N.</th><th>NAME of the ATHLETES</th><th>BIB NUMBER</th>{showCollege && <th>COLLEGE</th>}
              <th>FIRST</th><th>SECOND</th><th>THIRD</th>
              <th>BEST OF THREE<div className="sub">TRIALS</div></th><th>POSITION<div className="sub">Best 8 go to the final</div></th>
            </tr>
          </thead>
          <tbody><Rows athletes={athletes} n={rows} cols={8 + col} lead={fieldLead} /></tbody>
        </table>
      )}

      {kind === 'field' && trials === 6 && (
        <table className="bs-grid">
          <thead>
            <tr>
              <th colSpan={3 + col} />
              <th colSpan={3}>TRIALS</th><th colSpan={2} /><th colSpan={2}>TRIALS</th><th colSpan={2} /><th colSpan={3} />
            </tr>
            <tr>
              <th>S.N.</th><th>NAME of the ATHLETES</th><th>BIB NUMBER</th>{showCollege && <th>COLLEGE</th>}
              <th>FIRST</th><th>SECOND</th><th>THIRD</th>
              <th>BEST OF THREE<div className="sub">TRIALS</div></th><th>POSITION<div className="sub">After Three Trials</div></th>
              <th>FOURTH</th><th>FIFTH</th>
              <th>BEST OF Five<div className="sub">TRIALS</div></th><th>POSITION<div className="sub">After Five Trials</div></th>
              <th>SIXTH</th><th>BEST OF ALL<div className="sub">TRIALS</div></th><th>FINAL<div className="sub">POSITION</div></th>
            </tr>
          </thead>
          <tbody><Rows athletes={athletes} n={rows} cols={15 + col} lead={fieldLead} /></tbody>
        </table>
      )}

      {kind === 'vertical' && (
        <table className="bs-grid">
          <thead>
            <tr>
              <th colSpan={3 + col} />
              {Array.from({ length: 7 }, (_, i) => <th key={i} colSpan={3}>________ M.</th>)}
              <th colSpan={4} />
            </tr>
            <tr>
              <th>S.N.</th><th>NAME of the ATHLETES</th><th>BIB No.</th>{showCollege && <th>COLLEGE</th>}
              {Array.from({ length: 7 }, (_, i) => [1, 2, 3].map((n) => <th key={`${i}-${n}`}>{n}</th>))}
              <th>BEST<div className="sub">JUMP</div></th><th>TRIALS at<div className="sub">HEIGHT CLEARED</div></th>
              <th>TOTAL<div className="sub">FAILURE</div></th><th>FINAL<div className="sub">POSITION</div></th>
            </tr>
          </thead>
          <tbody><Rows athletes={athletes} n={rows} cols={3 + col + 21 + 4} lead={fieldLead} /></tbody>
        </table>
      )}

      {kind === 'combined' && days.map((day) => {
        const ds = discs.filter((d) => d.day === day);
        const last = day === allDays[allDays.length - 1];
        return (
          <div key={day}>
            <div style={{ fontWeight: 800, margin: '4px 0 2px' }}>DAY {day}</div>
            <table className="bs-grid">
              <thead>
                <tr>
                  <th colSpan={3 + col} />
                  {ds.map((d) => <th key={d.code} colSpan={2}>{d.name.toUpperCase()}</th>)}
                  <th colSpan={last ? 3 : 1} />
                </tr>
                <tr>
                  <th style={{ width: 28 }}>S.N.</th><th>NAME of the ATHLETES</th><th style={{ width: 52 }}>BIB No.</th>{showCollege && <th style={{ width: 70 }}>COLLEGE</th>}
                  {ds.map((d) => [
                    <th key={`${d.code}m`}>{d.kind === 'track' ? 'TIME' : 'MARK'}</th>,
                    <th key={`${d.code}p`}>PTS</th>,
                  ])}
                  <th>DAY {day}<div className="sub">TOTAL</div></th>
                  {last && <th>GRAND<div className="sub">TOTAL</div></th>}
                  {last && <th>POSITION</th>}
                </tr>
              </thead>
              <tbody>
                <Rows athletes={athletes} n={rows} cols={3 + col + ds.length * 2 + (last ? 3 : 1)} lead={fieldLead} />
              </tbody>
            </table>
          </div>
        );
      })}

      <div className="note">
        {kind === 'combined'
          ? 'Marks in metres (jumps and throws) or time. Points from the World Athletics tables. NM no valid mark (0 points). DNS / DNF / DQ: the athlete is not ranked. Equal totals: higher score in more disciplines wins.'
          : kind === 'track'
          ? 'Write the status (finished / DNS / DNF / DQ) and time against each lane.'
          : kind === 'field'
            ? (trials === 3 ? 'X foul · – pass · NM no valid mark. Three trials each; the best 8 of the heat go to the final (a new sheet, 3 new trials).' : 'X foul · – pass · NM no valid mark. Trials 4–6 for the best 8 after three trials.')
            : 'LEGEND: O cleared · – pass · X failure. Three failures in a row and the athlete is out.'}
        {absentNote && <div><b>Not competing (call room):</b> {absentNote}</div>}
      </div>
      <div className="sigs">
        {sigs.map((s) => (
          <div className="sig" key={s}>
            <div className="sigt">{s}</div>
            <div className="line">NAME:</div>
            <div className="line">SIGNATURE:</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Sheet styles (screen + print layout of the sheet itself; each page adds its own @page / hiding rules) */
export const SCORE_SHEET_CSS = `
  .bs-sheet { background: #fff; color: #111; border: 1px solid #cbd5e1; padding: 14px; margin-bottom: 16px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; }
  .bs-sheet .fed { text-align: center; font-size: 16px; font-weight: 900; letter-spacing: 1px; }
  .bs-sheet .meta { margin: 2px 0 4px; line-height: 1.35; }
  .bs-sheet .banner { border: 2px dashed #111; text-align: center; font-size: 17px; font-weight: 900; padding: 5px; margin-bottom: 6px; }
  .bs-sheet table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  .bs-sheet th, .bs-sheet td { border: 1px solid #374151; padding: 2px 3px; text-align: center; }
  .bs-sheet th { background: #f3f4f6; font-size: 9px; font-weight: 900; }
  .bs-sheet .sub { font-size: 8px; font-weight: 700; color: #4b5563; }
  .bs-sheet .bs-grid td { height: 24px; }
  .bs-sheet .bs-grid tr.filled td { height: 30px; }
  .bs-sheet .bs-grid td.fill { font-size: 12px; font-weight: 800; }
  .bs-sheet .bs-grid td.fill-left { text-align: left; padding-left: 6px; }
  .bs-sheet .legs { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; font-size: 10px; font-weight: 600; margin-top: 2px; }
  .bs-info td { text-align: left !important; }
  .bs-info .k { font-size: 8.5px; font-weight: 800; color: #4b5563; }
  .bs-info .rv { font-size: 10px; color: #111; }
  .bs-info .v { font-size: 12px; font-weight: 800; min-height: 15px; }
  .bs-info .rd-on { color: #111; background: #fde68a; border: 1.5px solid #111; padding: 0 4px; font-weight: 900; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .bs-info .rd-off { color: #9ca3af; text-decoration: line-through; font-weight: 600; }
  .bs-info .rd-sep { color: #9ca3af; }
  .bs-sheet .note { font-size: 9.5px; color: #4b5563; margin: 2px 0 6px; }
  .bs-sheet .sigs { display: flex; gap: 10px; margin-top: 8px; }
  .bs-sheet .sig { flex: 1; border: 1.5px dashed #111; padding: 6px 10px; min-height: 80px; }
  .bs-sheet .sigt { text-align: center; font-weight: 900; font-size: 11px; }
  .bs-sheet .line { font-size: 11px; font-weight: 800; margin-top: 14px; }
`;

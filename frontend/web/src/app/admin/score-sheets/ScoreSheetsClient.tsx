'use client';

import { useMemo, useState } from 'react';
import type { EventRecord } from '@/lib/records';
import { ScoreSheet as Sheet, SCORE_SHEET_CSS, sheetKindOf, type SheetEvent as Ev, type SheetKind as Kind, type SheetDiscipline as Disc } from '@/components/score-sheet/ScoreSheet';

const kindOf = (e: Ev): Kind | null => sheetKindOf(e.category);

const KIND_LABEL: Record<Kind, string> = { track: 'Track / relay / road', field: 'Throws and horizontal jumps', vertical: 'High jump and pole vault', combined: 'Decathlon and heptathlon (one sheet per day)' };

export default function ScoreSheetsClient({ events, disciplines, records }: { events: Ev[]; disciplines: Disc[]; records: EventRecord[] }) {
  const usable = useMemo(() => events.map((e) => ({ e, kind: kindOf(e) })).filter((x): x is { e: Ev; kind: Kind } => x.kind !== null), [events]);
  const [selected, setSelected] = useState<Set<string>>(new Set(usable.map((x) => x.e.id)));
  const [copies, setCopies] = useState(1);
  const [trackRows, setTrackRows] = useState(8);
  const [fieldRows, setFieldRows] = useState(14);
  const [fieldTrials, setFieldTrials] = useState<3 | 6>(6);

  const chosen = usable.filter((x) => selected.has(x.e.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const setKind = (k: Kind, on: boolean) => setSelected((s) => { const n = new Set(s); usable.filter((x) => x.kind === k).forEach((x) => (on ? n.add(x.e.id) : n.delete(x.e.id))); return n; });

  return (
    <div>
      <div className="bs-controls">
        <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0 }}>Blank score sheets</h1>
        <p style={{ color: '#475569', margin: '0.3rem 0 1rem' }}>
          Empty referee score cards (same layout as the officials app) for paper backup. Pick events, press Print, and choose “Save as PDF” to download.
          Landscape A4, one sheet per page.
        </p>

        {(['track', 'field', 'vertical', 'combined'] as Kind[]).map((k) => {
          const list = usable.filter((x) => x.kind === k);
          const all = list.every((x) => selected.has(x.e.id));
          return (
            <div key={k} style={{ marginBottom: '0.9rem' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                {KIND_LABEL[k]} ({list.length}){' '}
                <button type="button" className="bs-link" onClick={() => setKind(k, !all)}>{all ? 'Clear' : 'Select all'}</button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                {list.map(({ e }) => (
                  <label key={e.id} style={{ fontSize: 13 }}>
                    <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} /> {e.name}
                  </label>
                ))}
              </div>
            </div>
          );
        })}

        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', margin: '1rem 0' }}>
          <label>Copies of each <input type="number" min={1} max={10} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(10, +e.target.value || 1)))} style={{ width: 56 }} /></label>
          <label>Track rows <input type="number" min={4} max={16} value={trackRows} onChange={(e) => setTrackRows(Math.max(4, Math.min(16, +e.target.value || 8)))} style={{ width: 56 }} /></label>
          <label>Field rows <input type="number" min={8} max={20} value={fieldRows} onChange={(e) => setFieldRows(Math.max(8, Math.min(20, +e.target.value || 14)))} style={{ width: 56 }} /></label>
          <label>Throws / jumps sheet <select value={fieldTrials} onChange={(e) => setFieldTrials(e.target.value === '3' ? 3 : 6)}><option value={6}>6 trials (8 or fewer athletes)</option><option value={3}>3 trials (heat or final of 9+ athletes)</option></select></label>
          <button type="button" className="bs-print" disabled={!chosen.length} onClick={() => window.print()}>
            Print / save as PDF
          </button>
        </div>
      </div>

      <div className="bs-print-area">
        {chosen.flatMap(({ e, kind }) => {
          const ds = disciplines.filter((d) => d.event_code.toUpperCase() === e.code.toUpperCase());
          const rowsFor = kind === 'track' ? trackRows : kind === 'combined' ? 12 : fieldRows;
          // A decathlon / heptathlon gets one page per day
          const pages: (number | undefined)[] = kind === 'combined' ? [...new Set(ds.map((d) => d.day))] : [undefined];
          return Array.from({ length: copies }, (_, c) =>
            pages.map((day) => <Sheet key={`${e.id}-${c}-${day ?? 0}`} e={e} kind={kind} rows={rowsFor} discs={ds} onlyDay={day} trials={fieldTrials} records={records} />)
          ).flat();
        })}
      </div>

      <style>{`
        .bs-link { background: none; border: 0; color: #2563eb; cursor: pointer; font-size: 12px; }
        .bs-print { background: #0f172a; color: #fff; border: 0; border-radius: 8px; padding: 0.55rem 1.1rem; font-weight: 700; cursor: pointer; }
        .bs-print:disabled { opacity: .5; cursor: default; }
        .bs-print-area { margin-top: 1.5rem; }
        ${SCORE_SHEET_CSS}
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body * { visibility: hidden; }
          .bs-print-area, .bs-print-area * { visibility: visible; }
          .bs-print-area { position: absolute; left: 0; top: 0; width: 100%; margin: 0; }
          .bs-sheet { border: 0; margin: 0; padding: 0; page-break-after: always; break-after: page; }
          .bs-sheet:last-child { page-break-after: auto; break-after: auto; }
        }
      `}</style>
    </div>
  );
}

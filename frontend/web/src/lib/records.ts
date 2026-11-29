import { showTime } from '@/lib/result-marks';

/** VTU / National records per event (table event_records). mark = seconds, metres or points. */
export type EventRecord = {
  event_code: string;
  kind: 'VTU' | 'NATIONAL';
  mark: number;
  holder: string | null;
  college: string | null;
  year: number | null;
  meet: string | null;
};

export type MarkKind = 'track' | 'field' | 'combined';

export function markKind(category: string | null | undefined): MarkKind {
  const c = String(category || '');
  if (c === 'combined') return 'combined';
  return c.startsWith('field') ? 'field' : 'track';
}

export function formatRecordMark(kind: MarkKind, mark: number): string {
  if (kind === 'track') return showTime(mark);
  if (kind === 'field') return `${mark.toFixed(2)} m`;
  return `${Math.round(mark)} pts`;
}

/** Compare a result with a record: BROKEN = better than the record, EQUAL = same mark */
export function compareToRecord(kind: MarkKind, value: number | null | undefined, rec: number | null | undefined): 'BROKEN' | 'EQUAL' | null {
  if (value == null || rec == null) return null;
  const a = Math.round(value * 100);
  const b = Math.round(rec * 100);
  if (a === b) return 'EQUAL';
  return (kind === 'track' ? a < b : a > b) ? 'BROKEN' : null;
}

export function holderLine(r: EventRecord): string {
  return [r.holder, r.college ? `(${r.college})` : '', r.year ? String(r.year) : ''].filter(Boolean).join(' ');
}

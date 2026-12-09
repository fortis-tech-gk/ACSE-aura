'use client';

import { Fragment, useMemo, useState, useSyncExternalStore } from 'react';
import './downloads.css';

export type FinalRow = {
  id: string;
  code: string;
  name: string;
  gender: string;
  category: string;
  /** Session date of the final (YYYY-MM-DD) and its scheduled time (HH:MM) */
  day: string | null;
  time: string | null;
  sections: number;
  done: number;
  status: string;
  /** When the final was finished (ISO), null while any section is still open */
  finishedAt: string | null;
};

type Format = 'full' | 'top8' | 'top3' | 'top3d';
type StatusFilter = 'all' | 'finished' | 'live' | 'scheduled';

const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };
const STATUS: Record<string, string> = {
  SCHEDULED: 'Not started',
  CALL_ROOM: 'Call room',
  ON_TRACK: 'Ready',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  OFFICIAL: 'Official',
};
const FORMATS: { f: Format; label: string; cls: string }[] = [
  { f: 'top8', label: 'Top 8', cls: 'rd-btn' },
  { f: 'top3', label: 'Top 3 with photo', cls: 'rd-btn rd-gold' },
  { f: 'top3d', label: 'Top 3 with details', cls: 'rd-btn rd-navy' },
];
/** code → finishedAt of the version last opened for printing */
const PRINTED_KEY = 'aura-result-downloads-printed-v1';

// The printed map lives in localStorage; '' = nothing printed yet, null = not read yet (server render)
const printedListeners = new Set<() => void>();
function subscribePrinted(cb: () => void) {
  printedListeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    printedListeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}
function readPrinted(): string {
  try {
    return localStorage.getItem(PRINTED_KEY) || '';
  } catch {
    return '';
  }
}
function writePrinted(map: Record<string, string>) {
  try {
    localStorage.setItem(PRINTED_KEY, JSON.stringify(map));
  } catch {
    /* private mode: no highlight memory */
  }
  printedListeners.forEach((cb) => cb());
}

const isFinished = (f: FinalRow) => f.done === f.sections;
const groupOf = (gender: string) => (gender === 'mixed' ? 'mixed' : gender === 'women' ? 'women' : 'men');
const sheetHref = (f: FinalRow, format: Format) => `/admin/results/print?group=${groupOf(f.gender)}&format=${format}&event=${encodeURIComponent(f.code)}`;
const multiHref = (codes: string[], format: Format) => `/admin/results/print?format=${format}&events=${codes.map(encodeURIComponent).join(',')}`;

function dayLabel(day: string | null) {
  if (!day) return 'No date';
  const d = new Date(`${day}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short' });
}
function istTime(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}
const ms = (iso: string | null) => (iso ? new Date(iso).getTime() || 0 : 0);
const schedKey = (f: FinalRow) => `${f.day || '9999'} ${f.time || '99:99'} ${f.code}`;

export default function DownloadsClient({ finals }: { finals: FinalRow[] }) {
  const [newestFirst, setNewestFirst] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [day, setDay] = useState('');
  const [gender, setGender] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const printedRaw = useSyncExternalStore(subscribePrinted, readPrinted, () => null);
  const loadedPrinted = printedRaw !== null;
  const printed = useMemo<Record<string, string>>(() => {
    try {
      return (printedRaw && JSON.parse(printedRaw)) || {};
    } catch {
      return {};
    }
  }, [printedRaw]);

  const days = useMemo(() => [...new Set(finals.map((f) => f.day).filter(Boolean) as string[])].sort(), [finals]);
  const dayNo = (d: string | null) => (d ? days.indexOf(d) + 1 : 0);

  /** Finished first (in the order they finished, or newest first), then the rest in schedule order */
  const ordered = useMemo(() => {
    const done = finals.filter(isFinished).sort((a, b) => {
      const ta = ms(a.finishedAt);
      const tb = ms(b.finishedAt);
      if (!ta || !tb) return (ta ? 0 : 1) - (tb ? 0 : 1) || schedKey(a).localeCompare(schedKey(b));
      return newestFirst ? tb - ta : ta - tb;
    });
    const rest = finals.filter((f) => !isFinished(f)).sort((a, b) => schedKey(a).localeCompare(schedKey(b)));
    return [...done, ...rest];
  }, [finals, newestFirst]);

  const isNew = (f: FinalRow) => loadedPrinted && isFinished(f) && (!(f.code in printed) || ms(f.finishedAt) > ms(printed[f.code]));

  const q = query.trim().toLowerCase();
  const shown = ordered.filter((f) => {
    if (status === 'finished' && !isFinished(f)) return false;
    if (status === 'live' && (isFinished(f) || f.status === 'SCHEDULED')) return false;
    if (status === 'scheduled' && (isFinished(f) || f.status !== 'SCHEDULED')) return false;
    if (day && f.day !== day) return false;
    if (gender && f.gender !== gender) return false;
    if (!q) return true;
    const hay = `${f.name} ${f.code} ${GENDER[f.gender] || ''} ${dayLabel(f.day)} day ${dayNo(f.day)}`.toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });

  const finishedCodes = new Set(finals.filter(isFinished).map((f) => f.code));
  // Print in the order the list shows; drop anything reopened since it was ticked
  const selectedCodes = ordered.filter((f) => selected.has(f.code) && finishedCodes.has(f.code)).map((f) => f.code);
  const shownFinished = shown.filter(isFinished);
  const shownNew = shownFinished.filter(isNew);
  const counts = {
    finished: finals.filter(isFinished).length,
    live: finals.filter((f) => !isFinished(f) && f.status !== 'SCHEDULED').length,
    scheduled: finals.filter((f) => !isFinished(f) && f.status === 'SCHEDULED').length,
  };

  const toggle = (code: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });
  const selectMany = (rows: FinalRow[]) => setSelected((s) => new Set([...s, ...rows.map((f) => f.code)]));

  const markPrinted = (codes: string[]) => {
    const next = { ...printed };
    for (const c of codes) {
      const f = finals.find((x) => x.code === c);
      if (f?.finishedAt) next[c] = f.finishedAt;
      else if (f) next[c] = new Date().toISOString();
    }
    writePrinted(next);
  };

  return (
    <div className="rd">
      <div className="rd-card rd-pack">
        <b>All finished finals in one file</b>
        <div className="rd-btns">
          {(['men', 'women'] as const).map((g) => (
            <span key={g} style={{ display: 'contents' }}>
              {FORMATS.map(({ f, label }) => (
                <a key={f} className="rd-btn rd-light" href={`/admin/results/print?group=${g}&format=${f}`} target="_blank" rel="noopener">
                  {GENDER[g]}: {label}
                </a>
              ))}
            </span>
          ))}
        </div>
        <div className="rd-hint">Men and Women packs both include the 4x400m Mixed Relay.</div>
      </div>

      <div className="rd-card rd-filters">
        <input
          className="rd-search"
          type="search"
          placeholder="Search event, code, gender, day…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search finals"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Status">
          <option value="all">All finals ({finals.length})</option>
          <option value="finished">Finished ({counts.finished})</option>
          <option value="live">Waiting for the referee ({counts.live})</option>
          <option value="scheduled">Not started ({counts.scheduled})</option>
        </select>
        <select value={day} onChange={(e) => setDay(e.target.value)} aria-label="Day">
          <option value="">All days</option>
          {days.map((d, i) => (
            <option key={d} value={d}>
              Day {i + 1} · {dayLabel(d)}
            </option>
          ))}
        </select>
        <select value={gender} onChange={(e) => setGender(e.target.value)} aria-label="Gender">
          <option value="">Men, Women & Mixed</option>
          <option value="men">Men</option>
          <option value="women">Women</option>
          <option value="mixed">Mixed</option>
        </select>
        <div className="rd-toggle" role="group" aria-label="Order of finished finals">
          <button type="button" className={newestFirst ? '' : 'on'} onClick={() => setNewestFirst(false)} aria-pressed={!newestFirst}>
            Order finished
          </button>
          <button type="button" className={newestFirst ? 'on' : ''} onClick={() => setNewestFirst(true)} aria-pressed={newestFirst}>
            Newest first
          </button>
        </div>
      </div>

      <div className={`rd-card rd-selbar${selectedCodes.length ? ' active' : ''}`}>
        <div className="rd-btns">
          <button type="button" className="rd-btn rd-light" onClick={() => selectMany(shownFinished)} disabled={!shownFinished.length}>
            Select all finished{shown.length !== finals.length ? ' (shown)' : ''} ({shownFinished.length})
          </button>
          <button type="button" className="rd-btn rd-light" onClick={() => selectMany(shownNew)} disabled={!shownNew.length}>
            Select new ({shownNew.length})
          </button>
          <button type="button" className="rd-btn rd-light" onClick={() => setSelected(new Set())} disabled={!selected.size}>
            Clear
          </button>
          <span className="rd-count">{selectedCodes.length} selected</span>
        </div>
        <div className="rd-btns">
          <span className="rd-count">Print selected:</span>
          {FORMATS.map(({ f, label, cls }) =>
            selectedCodes.length ? (
              <a key={f} className={cls} href={multiHref(selectedCodes, f)} target="_blank" rel="noopener" onClick={() => markPrinted(selectedCodes)}>
                {label}
              </a>
            ) : (
              <span key={f} className={`${cls} rd-disabled`} aria-disabled="true">
                {label}
              </span>
            )
          )}
        </div>
        <div className="rd-hint">Prints the ticked finals in one file, in the order of the list below, each event on a new page. &quot;New&quot; = finished (or finished again) since this browser last opened its sheet.</div>
      </div>

      {!shown.length && <div className="rd-card rd-empty">No final matches these filters.</div>}

      <ul className="rd-list">
        {shown.map((f, i) => {
          const done = isFinished(f);
          const fresh = isNew(f);
          const firstPending = !done && (i === 0 || isFinished(shown[i - 1]));
          return (
            <Fragment key={f.id}>
            {firstPending && i > 0 && <li className="rd-divider">Not finished yet — schedule order</li>}
            <li className={`rd-row${done ? '' : ' pending'}${fresh ? ' new' : ''}${selected.has(f.code) && done ? ' sel' : ''}`}>
              <label className="rd-check">
                <input type="checkbox" checked={done && selected.has(f.code)} disabled={!done} onChange={() => toggle(f.code)} aria-label={`Select ${f.name}`} />
              </label>
              <div className="rd-info">
                <div>
                  <b>{f.name}</b>{' '}
                  {GENDER[f.gender] && !new RegExp(`\\b${GENDER[f.gender]}\\b`, 'i').test(f.name) && <span className="rd-g">{GENDER[f.gender]}</span>}
                  {fresh && <span className="rd-pill rd-pill-new">New</span>}
                  <span className={`rd-pill ${done ? 'rd-pill-done' : f.status === 'SCHEDULED' ? '' : 'rd-pill-live'}`}>
                    {done ? STATUS[f.status] || 'Completed' : STATUS[f.status] || f.status}
                    {!done && f.sections > 1 ? ` · ${f.done}/${f.sections} sections` : ''}
                  </span>
                </div>
                <div className="rd-meta">
                  {f.code}
                  {f.day ? ` · Day ${dayNo(f.day)} ${dayLabel(f.day)}${f.time ? ` ${f.time}` : ''}` : ''}
                  {done && f.sections > 1 ? ` · ${f.sections} sections` : ''}
                  {done && <> · <b className="rd-fin">Finished {f.finishedAt ? istTime(f.finishedAt) : '(time not known)'}</b></>}
                </div>
              </div>
              {done && (
                <div className="rd-btns">
                  {FORMATS.map(({ f: fmt, label, cls }) => (
                    <a key={fmt} className={cls} href={sheetHref(f, fmt)} target="_blank" rel="noopener" onClick={() => markPrinted([f.code])}>
                      {label}
                    </a>
                  ))}
                </div>
              )}
            </li>
            </Fragment>
          );
        })}
      </ul>
    </div>
  );
}

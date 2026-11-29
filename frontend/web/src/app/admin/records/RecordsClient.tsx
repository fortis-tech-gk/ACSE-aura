'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteRecordAction, saveRecordAction, type MeetBest, type RecordEvent } from '@/app/actions/records';
import { formatRecordMark, markKind, type EventRecord } from '@/lib/records';

const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1rem 1.2rem', marginBottom: '0.8rem' };
const btn: React.CSSProperties = { border: 0, borderRadius: 8, padding: '0.4rem 0.8rem', fontWeight: 700, cursor: 'pointer', background: '#0f172a', color: '#fff' };
const input: React.CSSProperties = { border: '1px solid #cbd5e1', borderRadius: 6, padding: '0.3rem 0.5rem', fontSize: 14 };
const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };

export default function RecordsClient({ events, records, meet, error, missingTable }: { events: RecordEvent[]; records: EventRecord[]; meet: MeetBest[]; error?: string; missingTable?: boolean }) {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [meetName, setMeetName] = useState('28th VTU Meet');
  const router = useRouter();
  const byKey = useMemo(() => new Map(records.map((r) => [`${r.event_code}|${r.kind}`, r])), [records]);
  const evByCode = useMemo(() => new Map(events.map((e) => [e.code, e])), [events]);
  const shown = events.filter((e) => !q.trim() || `${e.name} ${e.code}`.toLowerCase().includes(q.trim().toLowerCase()));

  function csv() {
    const rows = [['event_code', 'event', 'kind', 'mark', 'holder', 'college', 'year', 'meet']];
    for (const r of records) rows.push([r.event_code, evByCode.get(r.event_code)?.name || '', r.kind, formatRecordMark(markKind(evByCode.get(r.event_code)?.category), Number(r.mark)), r.holder || '', r.college || '', String(r.year ?? ''), r.meet || '']);
    const text = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = 'vtu-records.csv';
    a.click();
  }

  async function apply(m: MeetBest) {
    const ev = evByCode.get(m.event_code);
    if (!window.confirm(`Make ${m.holder} (${m.college}) the new ${m.kind} record in ${m.event_name}: ${formatRecordMark(markKind(ev?.category), m.mark)}?\n\nThe old holder is kept in the record history.`)) return;
    const mk = markKind(ev?.category);
    const r = await saveRecordAction({ event_code: m.event_code, kind: m.kind, mark: mk === 'track' ? String(m.mark) : String(m.mark), holder: m.holder, college: m.college, year: '2026', meet: meetName, category: ev?.category || '' });
    setMsg(r.success ? { ok: true, text: 'Record updated.' } : { ok: false, text: r.error || 'Not saved.' });
    if (r.success) router.refresh();
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '1.2rem' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>VTU &amp; National Records</h1>
      <p style={{ color: '#475569', margin: '0.3rem 0 1rem' }}>
        Records shown under each event on the public Results page. A result that breaks or equals one is tagged there automatically. After the meet, <b>Download CSV</b> and hand it on as the record sheet for the next meet.
      </p>
      {error && <div style={{ ...card, background: '#fef2f2', borderColor: '#fecaca' }}>{missingTable ? 'The event_records table is missing: apply migration 0062 first. ' : ''}{error}</div>}
      {msg && <div style={{ ...card, background: msg.ok ? '#f0fdf4' : '#fef2f2', color: msg.ok ? '#166534' : '#991b1b' }}>{msg.text}</div>}

      {meet.length > 0 && (
        <div style={{ ...card, background: '#fffbeb', borderColor: '#fcd34d' }}>
          <b>Records broken or equalled at this meet</b>
          <div style={{ margin: '6px 0' }}>Meet name stored with the record: <input value={meetName} onChange={(e) => setMeetName(e.target.value)} style={input} /></div>
          {meet.map((m) => (
            <div key={`${m.event_code}${m.kind}`} style={{ display: 'flex', gap: 10, alignItems: 'center', borderTop: '1px solid #fde68a', padding: '6px 0', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 260 }}><b>{m.event_name}</b> {m.kind === 'NATIONAL' ? 'National' : 'VTU'} record {m.status === 'BROKEN' ? 'BROKEN' : 'equalled'}: <b>{formatRecordMark(markKind(evByCode.get(m.event_code)?.category), m.mark)}</b> by {m.holder} ({m.college})</span>
              {m.status === 'BROKEN' && <button style={btn} onClick={() => apply(m)}>Set as new record</button>}
            </div>
          ))}
          <p style={{ fontSize: 12, color: '#92400e', margin: '6px 0 0' }}>Check wind and ratification before applying. Decathlon / Heptathlon are not auto-checked: edit those by hand.</p>
        </div>
      )}

      <div style={{ ...card, display: 'flex', gap: 12, alignItems: 'center' }}>
        <input placeholder="Search event" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...input, minWidth: 260 }} />
        <button style={btn} onClick={csv}>Download CSV</button>
        <span style={{ color: '#64748b', fontSize: 13 }}>{records.length} records saved</span>
      </div>

      {shown.map((e) => (
        <div key={e.code} style={card}>
          <b>{e.name}</b> <span style={{ color: '#64748b' }}>{GENDER[e.gender || ''] || ''} · {e.code}</span>
          {(['NATIONAL', 'VTU'] as const).map((k) => (
            <RecordRow key={k} ev={e} kind={k} rec={byKey.get(`${e.code}|${k}`)} meetName={meetName} setMsg={setMsg} />
          ))}
        </div>
      ))}
    </div>
  );
}

function RecordRow({ ev, kind, rec, meetName, setMsg }: { ev: RecordEvent; kind: 'VTU' | 'NATIONAL'; rec?: EventRecord; meetName: string; setMsg: (m: { ok: boolean; text: string }) => void }) {
  const router = useRouter();
  const mk = markKind(ev.category);
  const [mark, setMark] = useState(rec ? formatRecordMark(mk, Number(rec.mark)).replace(/ (m|pts)$/, '') : '');
  const [holder, setHolder] = useState(rec?.holder || '');
  const [college, setCollege] = useState(rec?.college || '');
  const [year, setYear] = useState(rec?.year ? String(rec.year) : '');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await saveRecordAction({ event_code: ev.code, kind, mark, holder, college, year, meet: rec?.meet || meetName, category: ev.category });
    setBusy(false);
    setMsg(r.success ? { ok: true, text: `${kind === 'VTU' ? 'VTU' : 'National'} record saved for ${ev.name}.` } : { ok: false, text: r.error || 'Not saved.' });
    if (r.success) router.refresh();
  }
  async function remove() {
    if (!window.confirm('Remove this record?')) return;
    const r = await deleteRecordAction(ev.code, kind);
    if (r.success) router.refresh();
    else setMsg({ ok: false, text: r.error || 'Not removed.' });
  }
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
      <span style={{ width: 70, fontWeight: 700, fontSize: 13 }}>{kind === 'VTU' ? 'VTU' : 'National'}</span>
      <input value={mark} onChange={(x) => setMark(x.target.value)} placeholder={mk === 'track' ? '10.31' : mk === 'field' ? 'metres' : 'points'} style={{ ...input, width: 90 }} />
      <input value={holder} onChange={(x) => setHolder(x.target.value)} placeholder="Holder name" style={{ ...input, width: 190 }} />
      <input value={college} onChange={(x) => setCollege(x.target.value)} placeholder="College" style={{ ...input, width: 130 }} />
      <input value={year} onChange={(x) => setYear(x.target.value)} placeholder="Year" style={{ ...input, width: 64 }} />
      <button style={btn} disabled={busy || !mark.trim()} onClick={save}>Save</button>
      {rec && <button style={{ ...btn, background: '#e2e8f0', color: '#0f172a' }} onClick={remove}>Remove</button>}
    </div>
  );
}

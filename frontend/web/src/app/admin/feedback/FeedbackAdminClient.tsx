'use client';

import { useMemo, useState } from 'react';
import type { AppFeedbackRow, MeetFeedbackRow } from '@/app/actions/feedback';
import { MEET_AREAS, MEET_QUESTIONS, MEET_ROLES } from '@/lib/meet-feedback';
import { PED_SUPPORT_QUESTIONS } from '@/lib/athlete-app/app-feedback';

/**
 * /admin/feedback (migration 0090): the Dr. ACS meet form (/feedback) and the ACS AURA x Fortis
 * app feedback from athletes and PEDs. Average per area, every comment, CSV download.
 */
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1.1rem 1.3rem', marginBottom: '1rem' };

const APP_AREAS: Record<'ATHLETE' | 'PED', { key: string; label: string }[]> = {
  ATHLETE: [
    { key: 'overall', label: 'Overall' },
    { key: 'login', label: 'Logging in' },
    { key: 'pass', label: 'My Pass and QR' },
    { key: 'events', label: 'My Events' },
    { key: 'reminders', label: 'Reminders / notifications' },
    { key: 'results', label: 'Results and standings' },
    { key: 'stay', label: 'Stay and meals' },
    { key: 'speed', label: 'Speed / weak network' },
  ],
  PED: [
    { key: 'overall', label: 'Overall' },
    { key: 'login', label: 'Logging in as PED' },
    { key: 'callroom', label: 'Call room attendance' },
    { key: 'reserves', label: 'Reserves' },
    { key: 'relays', label: 'Relay runners' },
    { key: 'results', label: 'Results and standings' },
    { key: 'alerts', label: 'Alerts' },
    { key: 'speed', label: 'Speed / weak network' },
    // /feedback-ped only (website)
    ...PED_SUPPORT_QUESTIONS,
  ],
};

type Tab = 'MEET' | 'ATHLETE' | 'PED';
const ROLE_TEXT: Record<string, string> = Object.fromEntries(MEET_ROLES.map((r) => [r.key, r.label]));

function avg(rows: { ratings: Record<string, number> }[], key: string): { avg: number | null; n: number } {
  const v = rows.map((r) => r.ratings?.[key]).filter((x): x is number => typeof x === 'number');
  return { avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length };
}

function csv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

function Averages({ areas, rows }: { areas: { key: string; label: string }[]; rows: { ratings: Record<string, number> }[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
      <tbody>
        {areas.map((a) => {
          const { avg: v, n } = avg(rows, a.key);
          return (
            <tr key={a.key} style={{ borderTop: '1px solid #f1f5f9' }}>
              <td style={{ padding: '0.45rem 0.4rem', fontWeight: a.key === 'overall' ? 800 : 500 }}>{a.label}</td>
              <td style={{ padding: '0.45rem 0.4rem', width: 220 }}>
                <div style={{ background: '#f1f5f9', borderRadius: 6, height: 10, overflow: 'hidden' }}>
                  <div style={{ width: `${v ? (v / 5) * 100 : 0}%`, height: '100%', background: v == null ? 'transparent' : v >= 4 ? '#15803d' : v >= 3 ? '#b45309' : '#b91c1c' }} />
                </div>
              </td>
              <td style={{ padding: '0.45rem 0.4rem', fontWeight: 800, whiteSpace: 'nowrap' }}>{v == null ? '–' : v.toFixed(2)}</td>
              <td style={{ padding: '0.45rem 0.4rem', color: '#64748b', whiteSpace: 'nowrap' }}>{n} answers</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function FeedbackAdminClient({ meet, app }: { meet: MeetFeedbackRow[]; app: AppFeedbackRow[] }) {
  const [tab, setTab] = useState<Tab>('MEET');
  const athletes = useMemo(() => app.filter((r) => r.respondent === 'ATHLETE'), [app]);
  const peds = useMemo(() => app.filter((r) => r.respondent === 'PED'), [app]);
  const appRows = tab === 'PED' ? peds : athletes;

  function exportMeet() {
    const head = ['Sent (IST)', 'Name', 'College', 'USN', 'Events', 'Contact', 'Attending as', 'Days', ...MEET_AREAS.map((a) => a.label), ...MEET_QUESTIONS.map((q) => q.label)];
    const body = meet.map((r) => [
      when(r.created_at),
      r.name,
      r.college,
      r.usn,
      r.events,
      r.contact,
      ROLE_TEXT[r.role] || r.role,
      (r.days || []).map((d) => `Day ${d}`).join(' '),
      ...MEET_AREAS.map((a) => r.ratings?.[a.key] ?? ''),
      r.liked,
      r.problem,
      r.delays,
      r.thanks,
    ]);
    download('meet-feedback.csv', csv([head, ...body]));
  }
  function exportApp() {
    const areas = APP_AREAS[tab === 'PED' ? 'PED' : 'ATHLETE'];
    const head = ['Updated (IST)', tab === 'PED' ? 'PED' : 'Athlete', 'College', 'Platform', ...areas.map((a) => a.label), 'Use next meet?', 'Liked most', 'Improve / add'];
    const body = appRows.map((r) => [when(r.updated_at), r.who, r.college, r.platform, ...areas.map((a) => r.ratings?.[a.key] ?? ''), r.would_use, r.liked, r.improve]);
    download(tab === 'PED' ? 'app-feedback-peds.csv' : 'app-feedback-athletes.csv', csv([head, ...body]));
  }

  const tabs: { key: Tab; text: string; n: number }[] = [
    { key: 'MEET', text: 'Meet (Dr. ACS form)', n: meet.length },
    { key: 'ATHLETE', text: 'App – athletes', n: athletes.length },
    { key: 'PED', text: 'App – PEDs', n: peds.length },
  ];
  const btn: React.CSSProperties = { border: '1px solid #cbd5e1', background: '#f8fafc', borderRadius: 8, padding: '0.45rem 0.9rem', fontWeight: 700, cursor: 'pointer' };

  return (
    <div style={{ maxWidth: 1100 }}>
      <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0f2744', margin: '0 0 0.3rem' }}>⭐ Feedback</h1>
      <p style={{ color: '#475569', margin: '0 0 1rem' }}>
        Meet form: <a href="/feedback" target="_blank">/feedback</a> (public). App feedback: athletes app, <a href="/athlete/feedback" target="_blank">/athlete/feedback</a> and{' '}
        <a href="/feedback-ped" target="_blank">/feedback-ped</a> (PED login). One app answer per athlete and per college PED.
      </p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: '1rem' }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            style={{ ...btn, background: tab === t.key ? '#0f2744' : '#fff', color: tab === t.key ? '#fff' : '#0f2744', borderColor: tab === t.key ? '#0f2744' : '#cbd5e1' }}
          >
            {t.text} · {t.n}
          </button>
        ))}
      </div>

      {tab === 'MEET' ? (
        <>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
              <strong>
                Average rating (5 = Excellent) · {meet.length} forms ·{' '}
                {MEET_ROLES.map((r) => `${r.label.split(/ \/| \(/)[0]} ${meet.filter((m) => m.role === r.key).length}`).join(' · ')}
              </strong>
              <button type="button" style={btn} onClick={exportMeet} disabled={!meet.length}>
                Download CSV (Excel)
              </button>
            </div>
            <Averages areas={[...MEET_AREAS].sort((x, y) => Number(y.key === 'overall') - Number(x.key === 'overall'))} rows={meet} />
          </div>
          {meet.map((r) => (
            <div key={r.id} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <strong>
                  {r.name} · {r.college}
                  {r.usn ? ` · ${r.usn}` : ''}
                </strong>
                <span style={{ color: '#64748b', fontSize: 13 }}>
                  {ROLE_TEXT[r.role]} · {(r.days || []).map((d) => `D${d}`).join(' ')} · {when(r.created_at)}
                  {r.ratings?.overall ? ` · Overall ${r.ratings.overall}/5` : ''}
                </span>
              </div>
              {(r.events || r.contact) && (
                <div style={{ color: '#475569', fontSize: 13 }}>
                  {r.events}
                  {r.events && r.contact ? ' · ' : ''}
                  {r.contact}
                </div>
              )}
              {MEET_QUESTIONS.map((q) =>
                (r as any)[q.key] ? (
                  <div key={q.key} style={{ marginTop: 6, fontSize: 14 }}>
                    <span style={{ color: '#64748b' }}>{q.label}</span>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{(r as any)[q.key]}</div>
                  </div>
                ) : null
              )}
            </div>
          ))}
        </>
      ) : (
        <>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
              <strong>
                Average rating (5 = Excellent) · {appRows.length} answers · Use next meet: Yes {appRows.filter((r) => r.would_use === 'YES').length} · Maybe{' '}
                {appRows.filter((r) => r.would_use === 'MAYBE').length} · No {appRows.filter((r) => r.would_use === 'NO').length}
              </strong>
              <button type="button" style={btn} onClick={exportApp} disabled={!appRows.length}>
                Download CSV (Excel)
              </button>
            </div>
            <Averages areas={APP_AREAS[tab === 'PED' ? 'PED' : 'ATHLETE']} rows={appRows} />
          </div>
          {appRows
            .filter((r) => r.liked || r.improve)
            .map((r) => (
              <div key={r.id} style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>
                    {r.who} · {r.college}
                  </strong>
                  <span style={{ color: '#64748b', fontSize: 13 }}>
                    {r.platform || ''} · Overall {r.ratings?.overall ?? '–'}/5 · {when(r.updated_at)}
                  </span>
                </div>
                {r.liked && (
                  <div style={{ marginTop: 6, fontSize: 14 }}>
                    <span style={{ color: '#64748b' }}>Liked most</span>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{r.liked}</div>
                  </div>
                )}
                {r.improve && (
                  <div style={{ marginTop: 6, fontSize: 14 }}>
                    <span style={{ color: '#64748b' }}>Improve / add</span>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{r.improve}</div>
                  </div>
                )}
              </div>
            ))}
        </>
      )}
    </div>
  );
}

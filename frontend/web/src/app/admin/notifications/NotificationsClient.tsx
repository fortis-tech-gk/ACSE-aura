'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { sendBroadcastAction, type Audience, type Broadcast, type OpenScreen } from '@/app/actions/notifications';

const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1.1rem 1.3rem', marginBottom: '1rem' };
const input: React.CSSProperties = { width: '100%', border: '1px solid #cbd5e1', borderRadius: 8, padding: '0.55rem 0.7rem', fontSize: 15, fontFamily: 'inherit' };
const label: React.CSSProperties = { display: 'block', fontWeight: 700, fontSize: 13, color: '#334155', margin: '0.8rem 0 0.3rem' };

const TEMPLATES: { name: string; title: string; body: string; open?: OpenScreen }[] = [
  {
    name: 'Semis & Finals',
    title: '📋 Semis & Finals: Follow the Order of Events',
    body: 'Athletes in semi-finals and finals: your timing is as per the Order of Events, not the heats. Check your event time and report to the call room on time. Missing the call room means you cannot compete. Tap to open the Order of Events.',
    open: 'order-of-events',
  },
  {
    name: 'Feedback',
    title: '⭐ Give your feedback',
    body: 'How did the AURA Athletes app work for you at the meet? Tap to rate it in one minute and tell us what to improve.',
    open: 'feedback',
  },
  { name: 'March Past', title: '🎺 March Past in progress', body: 'The March Past is going on now. All further events will continue after the March Past.' },
  { name: 'Events resuming', title: '▶️ Events resuming', body: 'Events are resuming now. Please follow the call room timings in the app.' },
  { name: 'Short break', title: '⏸️ Short break', body: 'Events are paused for a short break. We will notify you when they resume.' },
  { name: 'Weather delay', title: '🌧️ Weather delay', body: 'Events are delayed due to weather. Please stay near the stadium and wait for the next update.' },
  { name: 'Schedule change', title: '🕒 Schedule change', body: 'The schedule has changed. Please check your events in the app for the new call room times.' },
];

const AUDIENCE: { key: Audience; text: string }[] = [
  { key: 'ALL', text: 'Everyone (athletes + PEDs)' },
  { key: 'ATHLETES', text: 'Athletes only' },
  { key: 'PEDS', text: 'College PEDs only' },
];

const OPEN: { key: OpenScreen; text: string }[] = [
  { key: null, text: 'App home (default)' },
  { key: 'order-of-events', text: 'Order of Events' },
  { key: 'events', text: 'My Events (athletes)' },
  { key: 'feedback', text: 'App feedback form (athletes + PEDs)' },
];

const STATUS: Record<Broadcast['status'], { bg: string; fg: string; text: string }> = {
  PENDING: { bg: '#fef9c3', fg: '#854d0e', text: 'Queued' },
  SENDING: { bg: '#dbeafe', fg: '#1e40af', text: 'Sending…' },
  SENT: { bg: '#dcfce7', fg: '#166534', text: 'Sent' },
  FAILED: { bg: '#fee2e2', fg: '#991b1b', text: 'Failed' },
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '—';

export default function NotificationsClient({
  broadcasts,
  devices,
  error,
}: {
  broadcasts: Broadcast[];
  devices: { all: number; athletes: number; peds: number };
  error?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('ALL');
  const [openScreen, setOpenScreen] = useState<OpenScreen>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const count = audience === 'ALL' ? devices.all : audience === 'ATHLETES' ? devices.athletes : devices.peds;
  const inFlight = broadcasts.some((b) => b.status === 'PENDING' || b.status === 'SENDING');

  // Refresh while a message is still queued / sending
  useEffect(() => {
    if (!inFlight) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [inFlight, router]);

  function send() {
    setMsg(null);
    const who = AUDIENCE.find((a) => a.key === audience)!.text;
    const opens = openScreen ? `\nTap opens: ${OPEN.find((o) => o.key === openScreen)!.text}` : '';
    if (!window.confirm(`Send this notification to ${who} — about ${count} devices?\n\n${title.trim()}\n${body.trim()}${opens}`)) return;
    start(async () => {
      const r = await sendBroadcastAction({ title, body, audience, openScreen });
      if (r.ok) {
        setMsg({ ok: true, text: 'Notification sent. Delivery status is shown below.' });
        setTitle('');
        setBody('');
        setOpenScreen(null);
      } else setMsg({ ok: false, text: r.error || 'Could not send.' });
      router.refresh();
    });
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '1.5rem 1rem' }}>
      <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>📣 Send Notification</h1>
      <p style={{ color: '#475569', marginTop: 4 }}>
        Push a message to the AURA Athletes app and the athletes&apos; website (iPhones). It arrives on the phone like a call room alert.
      </p>
      {error && (
        <div style={{ ...card, background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
          Could not load notifications: {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '1rem' }} className="notif-grid">
        <style>{`@media (max-width: 820px) { .notif-grid { grid-template-columns: 1fr !important; } }`}</style>
        <div style={card}>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#334155', marginBottom: 6 }}>Quick messages</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {TEMPLATES.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  setTitle(t.title);
                  setBody(t.body);
                  setOpenScreen(t.open ?? null);
                  setMsg(null);
                }}
                style={{ border: '1px solid #cbd5e1', background: '#f8fafc', borderRadius: 999, padding: '0.3rem 0.75rem', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
              >
                {t.name}
              </button>
            ))}
          </div>

          <label style={label} htmlFor="notif-title">
            Title <span style={{ color: '#94a3b8', fontWeight: 500 }}>({title.length}/80)</span>
          </label>
          <input id="notif-title" style={input} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 🎺 March Past in progress" />

          <label style={label} htmlFor="notif-body">
            Message <span style={{ color: '#94a3b8', fontWeight: 500 }}>({body.length}/400)</span>
          </label>
          <textarea id="notif-body" style={{ ...input, minHeight: 110, resize: 'vertical' }} value={body} maxLength={400} onChange={(e) => setBody(e.target.value)} placeholder="What should everyone know?" />

          <div style={label}>Send to</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {AUDIENCE.map((a) => (
              <label key={a.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
                <input type="radio" name="audience" checked={audience === a.key} onChange={() => setAudience(a.key)} />
                {a.text}
                <span style={{ color: '#64748b', fontSize: 12 }}>
                  ({a.key === 'ALL' ? devices.all : a.key === 'ATHLETES' ? devices.athletes : devices.peds} devices)
                </span>
              </label>
            ))}
          </div>

          <div style={label}>Tapping it opens</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {OPEN.map((o) => (
              <label key={String(o.key)} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
                <input type="radio" name="open-screen" checked={openScreen === o.key} onChange={() => setOpenScreen(o.key)} />
                {o.text}
              </label>
            ))}
          </div>

          <button
            type="button"
            onClick={send}
            disabled={pending || !title.trim() || !body.trim()}
            style={{
              marginTop: '1.1rem',
              width: '100%',
              border: 0,
              borderRadius: 10,
              padding: '0.8rem',
              fontSize: 16,
              fontWeight: 800,
              color: '#fff',
              background: pending || !title.trim() || !body.trim() ? '#94a3b8' : '#b91c1c',
              cursor: pending ? 'wait' : 'pointer',
            }}
          >
            {pending ? 'Sending…' : `📣 Send to ${count} devices`}
          </button>
          {msg && (
            <div role="status" style={{ marginTop: 10, padding: '0.6rem 0.8rem', borderRadius: 8, fontWeight: 600, fontSize: 14, background: msg.ok ? '#dcfce7' : '#fee2e2', color: msg.ok ? '#166534' : '#991b1b' }}>
              {msg.text}
            </div>
          )}
        </div>

        <div style={{ ...card, background: '#0f172a', border: 0 }}>
          <div style={{ color: '#94a3b8', fontSize: 12, fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>PREVIEW ON THE PHONE</div>
          <div style={{ background: 'rgba(255,255,255,0.95)', borderRadius: 16, padding: '0.8rem 0.9rem', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b', marginBottom: 4 }}>
              <span style={{ width: 18, height: 18, borderRadius: 5, background: '#b91c1c', display: 'inline-block' }} />
              AURA Athletes · now
            </div>
            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 15, wordBreak: 'break-word' }}>{title.trim() || 'Title'}</div>
            <div style={{ color: '#334155', fontSize: 14, marginTop: 2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{body.trim() || 'Your message appears here.'}</div>
          </div>
          <p style={{ color: '#94a3b8', fontSize: 12, marginTop: 12, lineHeight: 1.5 }}>
            Phones with notifications turned off, no internet, or an app build from before 30 Nov (Android) will not show it. Keep the title short — long text is cut on the lock screen.
          </p>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>Sent notifications</div>
        {broadcasts.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: 14 }}>Nothing sent yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: '#475569', borderBottom: '2px solid #e2e8f0' }}>
                  <th style={{ padding: '0.4rem' }}>Time</th>
                  <th style={{ padding: '0.4rem' }}>Message</th>
                  <th style={{ padding: '0.4rem' }}>To</th>
                  <th style={{ padding: '0.4rem' }}>Status</th>
                  <th style={{ padding: '0.4rem' }}>Delivered</th>
                  <th style={{ padding: '0.4rem' }}>By</th>
                </tr>
              </thead>
              <tbody>
                {broadcasts.map((b) => {
                  const s = STATUS[b.status];
                  return (
                    <tr key={b.id} style={{ borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' }}>
                      <td style={{ padding: '0.5rem 0.4rem', whiteSpace: 'nowrap' }}>{fmt(b.created_at)}</td>
                      <td style={{ padding: '0.5rem 0.4rem' }}>
                        <div style={{ fontWeight: 700 }}>{b.title}</div>
                        <div style={{ color: '#475569' }}>{b.body}</div>
                        {b.open_screen && <div style={{ color: '#1e40af', fontSize: 12 }}>Tap opens: {OPEN.find((o) => o.key === b.open_screen)?.text}</div>}
                        {b.error && <div style={{ color: '#991b1b', fontSize: 12 }}>{b.error}</div>}
                      </td>
                      <td style={{ padding: '0.5rem 0.4rem', whiteSpace: 'nowrap' }}>{AUDIENCE.find((a) => a.key === b.audience)?.text.split(' (')[0]}</td>
                      <td style={{ padding: '0.5rem 0.4rem' }}>
                        <span style={{ background: s.bg, color: s.fg, borderRadius: 999, padding: '0.15rem 0.6rem', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap' }}>{s.text}</span>
                      </td>
                      <td style={{ padding: '0.5rem 0.4rem', whiteSpace: 'nowrap' }}>{b.device_count == null ? '—' : `${b.sent_count ?? 0} / ${b.device_count}`}</td>
                      <td style={{ padding: '0.5rem 0.4rem' }}>{b.created_by}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

import { requireAdmin } from '@/lib/auth-guard';
import { supabaseAdmin } from '@/lib/supabase';
import Link from 'next/link';
import { ScheduleManagerView } from './schedule-view';

export const metadata = {
  title: 'Meet Schedule & Heat Seeding Engine — VTU SportsOS',
};

export default async function AdminSchedulePage() {
  await requireAdmin();

  // Fetch all sessions with schedule items and events
  const [{ data: sessions }, { data: events }, { data: combinedSlots }] = await Promise.all([supabaseAdmin
    .from('schedule_sessions')
    .select(`
      id,
      session_name,
      session_date,
      start_time,
      end_time,
      schedule_items(
        id,
        stage,
        scheduled_time,
        estimated_duration_min,
        call_room_time,
        status,
        events(id, name, code, gender, category, start_type)
      )
    `)
    .order('session_date', { ascending: true })
    .order('start_time', { ascending: true }),
    // all events for the heat draw generator modal (read at the same time)
    supabaseAdmin
    .from('events')
    .select('id, name, code, gender, category, start_type')
    .order('name'),
    // Decathlon / heptathlon discipline slots over two days (migration 0072)
    supabaseAdmin
      .from('combined_event_slots')
      .select('id, seq, discipline, scheduled_time, call_room_time, events(name, code), schedule_sessions(session_name, session_date)')
      .order('seq'),
  ]);

  const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
  const slots = ((combinedSlots || []) as any[])
    .map((r) => ({ ...r, ev: one<any>(r.events), sess: one<any>(r.schedule_sessions) }))
    .sort((a, b) => `${a.ev?.code}|${String(a.seq).padStart(2, '0')}`.localeCompare(`${b.ev?.code}|${String(b.seq).padStart(2, '0')}`));
  const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '—');

  const normalizedSessions = (sessions || []).map((s: any) => ({
    ...s,
    schedule_items: (s.schedule_items || []).map((item: any) => ({
      ...item,
      events: Array.isArray(item.events) ? item.events[0] : item.events,
    })),
  }));

  return (
    <div className="container" id="admin-schedule-container">
      {/* Top Breadcrumb & Heading */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }} className="no-print">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem' }}>
            <Link href="/admin/colleges" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.9rem' }}>
              Colleges
            </Link>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <Link href="/admin/bids" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.9rem' }}>
              Bib Numbers
            </Link>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <Link href="/admin/amendments" style={{ color: 'var(--accent-cyan)', textDecoration: 'none', fontSize: '0.9rem' }}>
              Amendments
            </Link>
            <span style={{ color: 'var(--text-secondary)' }}>•</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.9rem' }}>Schedule &amp; Heats</span>
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800 }}>
            Meet Schedule &amp; Heat Draw Engine
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            World Athletics Rule 166.4 Serpentine Seeding &amp; Preferred Lane Allocation (Lanes 4, 5, 3, 6, 2, 7, 1, 8)
          </p>
        </div>
      </div>

      <ScheduleManagerView
        initialSessions={normalizedSessions}
        events={events || []}
      />

      {slots.length > 0 && (
        <section style={{ marginTop: '2rem' }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)' }}>Decathlon &amp; Heptathlon disciplines</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: '0.3rem 0 0.8rem' }}>
            Each combined event is one group (one heat) in the apps; its call room and heat use the first discipline&apos;s slot above.
            Athletes see and get reminders for every discipline below.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border-color, #cbd5e1)' }}>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Event</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>#</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Discipline</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Day</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Call room</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Start</th>
                </tr>
              </thead>
              <tbody>
                {slots.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color, #e2e8f0)' }}>
                    <td style={{ padding: '0.4rem 0.6rem', fontWeight: 700 }}>{r.ev?.name}</td>
                    <td style={{ padding: '0.4rem 0.6rem' }}>{r.seq}</td>
                    <td style={{ padding: '0.4rem 0.6rem' }}>{r.discipline}</td>
                    <td style={{ padding: '0.4rem 0.6rem' }}>{r.sess?.session_name} ({r.sess?.session_date})</td>
                    <td style={{ padding: '0.4rem 0.6rem' }}>{hhmm(r.call_room_time)}</td>
                    <td style={{ padding: '0.4rem 0.6rem', fontWeight: 700 }}>{hhmm(r.scheduled_time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

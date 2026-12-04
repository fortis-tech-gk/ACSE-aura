'use client';
import React, { useMemo, useState } from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { CACHE_KEYS, useCachedFetch } from '@/lib/athlete-app/hooks';
import type { BestAthleteRow, LiveLeaderboard, StandingRow } from '@/lib/athlete-app/types';
import { fmtMark } from '@/lib/athlete-app/format';
import { AppHeader, Card, Muted, OfflineBanner, Screen, Segmented, colors } from '../../_components/ui';

type View_ = 'overall' | 'men' | 'women' | 'athletes';
const TABS: { key: View_; label: string }[] = [
  { key: 'overall', label: 'Overall' },
  { key: 'men', label: 'Men' },
  { key: 'women', label: 'Women' },
  { key: 'athletes', label: 'Athletes' },
];

const pts = (v: number | string) => {
  const n = Number(v) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};

export default function LeaderboardScreen() {
  const { me } = useAthleteSession();
  const [view, setView] = useState<View_>('overall');
  const { data, loading, offline, savedAt, error, reload } = useCachedFetch<LiveLeaderboard>(CACHE_KEYS.leaderboard, '/live/leaderboard', { pollMs: 30_000 });
  const myCollegeId = me?.athlete.college?.id;
  const st = useMemo(() => data?.standings || {}, [data]);

  const rows: StandingRow[] = useMemo(() => {
    const list = view === 'overall' ? st.combined : view === 'men' ? st.mens : view === 'women' ? st.womens : [];
    return list || [];
  }, [st, view]);

  const athletes: { title: string; list: BestAthleteRow[] }[] = useMemo(
    () => [
      { title: 'Best Male Athlete', list: st.best_male_athletes || [] },
      { title: 'Best Female Athlete', list: st.best_female_athletes || [] },
    ],
    [st]
  );

  // Show the top 25, plus my college if it is further down
  const scored = rows.filter((r) => Number(r.total_points) > 0);
  const top = scored.slice(0, 25);
  const mine = rows.find((r) => r.college_id === myCollegeId);
  const showMineBelow = mine && !top.some((r) => r.college_id === myCollegeId);
  const updated = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;

  return (
    <Screen
      header={
        <AppHeader
          eyebrow="Championship"
          title="Standings"
          subtitle={`Updates every 30 s${updated ? ` · last ${updated}` : ''}`}
          onRefresh={reload}
          refreshing={loading}
          right={
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 999, padding: '6px 11px', border: '1px solid rgba(233,199,104,0.45)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: offline ? colors.amber : '#38d39f' }} />
              <span style={{ fontSize: 12, fontWeight: 900, color: '#fff', letterSpacing: 0.5 }}>{offline ? 'Offline' : 'Live'}</span>
            </div>
          }
        />
      }
    >
      <OfflineBanner offline={offline} lastSyncedAt={savedAt} />

      <Segmented value={view} options={TABS} onChange={setView} />

      {!data && (
        <Card>
          <Muted>{error || (loading ? 'Loading standings…' : 'Tap refresh to load the leaderboard.')}</Muted>
        </Card>
      )}

      {data && view !== 'athletes' && (
        <Card className="flush">
          <div className="aa-st-row head">
            <span className="aa-st-rank">#</span>
            <span className="aa-st-name">College</span>
            <span className="aa-st-medal">🥇</span>
            <span className="aa-st-medal">🥈</span>
            <span className="aa-st-medal">🥉</span>
            <span className="aa-st-pts">Pts</span>
          </div>
          {top.length === 0 && (
            <div style={{ padding: 16 }}>
              <Muted>No points scored yet. Standings appear once the first finals are official.</Muted>
            </div>
          )}
          {top.map((r) => (
            <CollegeRow key={r.college_id} r={r} mine={r.college_id === myCollegeId} />
          ))}
          {showMineBelow && mine && (
            <>
              <div style={{ textAlign: 'center', padding: '2px 0', borderTop: `1px solid ${colors.border}`, color: colors.muted, fontWeight: 900 }}>⋯</div>
              <CollegeRow r={mine} mine />
            </>
          )}
        </Card>
      )}

      {data &&
        view === 'athletes' &&
        athletes.map((group) => (
          <Card key={group.title} gap={8}>
            <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>{group.title}</div>
            {group.list.length === 0 && <Muted>No finals scored yet.</Muted>}
            {group.list.slice(0, 10).map((a) => {
              const isMe = a.profile_id === me?.athlete.id;
              return (
                <div key={a.profile_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 4px', borderRadius: 10, background: isMe ? colors.goldSoft : undefined }}>
                  <span style={{ width: 22, textAlign: 'center', fontSize: 15, fontWeight: 900, color: colors.navy }}>{a.rank}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="aa-ellipsis" style={{ fontSize: 15, fontWeight: 800 }}>
                      {a.athlete_name}
                      {isMe ? '  (you)' : ''}
                    </div>
                    <Muted style={{ fontSize: 12 }}>
                      {a.college_code}
                      {a.bid_number ? ` · Bib ${a.bid_number}` : ''} · 🥇{a.golds} 🥈{a.silvers} 🥉{a.bronzes}
                    </Muted>
                    {a.best_event && (
                      <Muted style={{ fontSize: 12 }}>
                        {a.best_event}
                        {a.best_mark != null && a.best_mark_unit ? ` · ${fmtMark(Number(a.best_mark), a.best_mark_unit)}` : ''}
                      </Muted>
                    )}
                  </div>
                  <span style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>{pts(a.total_points)}</span>
                </div>
              );
            })}
          </Card>
        ))}

      {data && (
        <Muted style={{ fontSize: 12 }}>
          {view === 'athletes'
            ? "Best Athlete: the total of the World Athletics scoring-table points of all of an athlete's performances in finals (heats do not count). Ties go to the higher single score."
            : `${view === 'overall' ? 'Overall: every event' : `${view === 'men' ? "Men's" : "Women's"} college: the division's events, relays included`}. Individual 5 / 3 / 1, combined events and relays 10 / 6 / 2. Mixed Relay counts for Overall only.`}
        </Muted>
      )}
    </Screen>
  );
}

function CollegeRow({ r, mine }: { r: StandingRow; mine: boolean }) {
  return (
    <div className={`aa-st-row${mine ? ' mine' : ''}`}>
      <span className="aa-st-rank" style={r.rank <= 3 ? { color: colors.goldDeep } : undefined}>
        {r.rank}
      </span>
      <div className="aa-st-name">
        <div className="aa-ellipsis" style={{ fontSize: 15, fontWeight: 800 }}>
          {r.college_code}
          {mine ? '  ★ you' : ''}
        </div>
        <div className="aa-ellipsis" style={{ fontSize: 11, color: colors.muted }}>
          {r.college_name}
        </div>
      </div>
      <span className="aa-st-medal">{r.golds}</span>
      <span className="aa-st-medal">{r.silvers}</span>
      <span className="aa-st-medal">{r.bronzes}</span>
      <span className="aa-st-pts">{pts(r.total_points)}</span>
    </div>
  );
}

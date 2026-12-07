'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { CACHE_KEYS, useCachedFetch } from '@/lib/athlete-app/hooks';
import type { LiveLeaderboard } from '@/lib/athlete-app/types';
import { AppHeader, OfflineBanner, Screen, colors } from '../../_components/ui';
import { StandingsBody } from '../../_components/Standings';

export default function LeaderboardScreen() {
  const { me } = useAthleteSession();
  const { data, loading, offline, savedAt, error, reload } = useCachedFetch<LiveLeaderboard>(CACHE_KEYS.leaderboard, '/live/leaderboard', { pollMs: 30_000 });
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

      <StandingsBody data={data} loading={loading} error={error} myCollegeId={me?.athlete.college?.id} myAthleteId={me?.athlete.id} />
    </Screen>
  );
}

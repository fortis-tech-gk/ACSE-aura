import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAthleteSession } from '@/lib/athlete-session';
import { useCachedFetch } from '@/lib/useCachedFetch';
import type { LiveLeaderboard } from '@/lib/types';
import { AppHeader, OfflineBanner, Screen, colors } from '@/components/ui';
import { StandingsBody } from '@/components/Standings';

export default function LeaderboardScreen() {
  const { me } = useAthleteSession();
  const { data, loading, offline, savedAt, error, reload } = useCachedFetch<LiveLeaderboard>('@aura/leaderboard', '/live/leaderboard', {
    pollMs: 30_000,
  });
  const updated = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;

  return (
    <Screen
      refreshing={loading}
      onRefresh={reload}
      header={
        <AppHeader
          eyebrow="Championship"
          title="Standings"
          subtitle={`Updates every 30 s${updated ? ` · last ${updated}` : ''}`}
          right={
            <View style={s.live}>
              <View style={[s.dot, { backgroundColor: offline ? colors.amber : '#38d39f' }]} />
              <Text style={s.liveText}>{offline ? 'Offline' : 'Live'}</Text>
            </View>
          }
        />
      }
    >
      <OfflineBanner offline={offline} lastSyncedAt={savedAt} />
      <StandingsBody data={data} loading={loading} error={error} myCollegeId={me?.athlete.college?.id} myAthleteId={me?.athlete.id} />
    </Screen>
  );
}

const s = StyleSheet.create({
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(233,199,104,0.45)' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 12, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
});

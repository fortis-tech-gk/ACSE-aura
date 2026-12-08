import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PedHeat, PedHeatEntry } from '@/lib/ped-session';
import type { LiveLeaderboard } from '@/lib/types';
import { useCachedFetch } from '@/lib/useCachedFetch';
import { fmtDay, fmtTime, ordinal } from '@/lib/format';
import { Card, Icon, Muted, Pill, Segmented, colors } from '@/components/ui';
import { StandingsBody } from '@/components/Standings';
import { heatTitle } from './PedAttendance';

export type ResultsView = 'mine' | 'all' | 'standings';
export const RESULTS_VIEWS: { key: ResultsView; label: string }[] = [
  { key: 'mine', label: 'My college' },
  { key: 'all', label: 'All events' },
  { key: 'standings', label: 'Standings' },
];

export function PedResults({
  view,
  onView,
  data,
  collegeId,
}: {
  view: ResultsView;
  onView: (v: ResultsView) => void;
  data: { heats?: PedHeat[] } | null;
  collegeId?: string | null;
}) {
  return (
    <View style={{ gap: 12 }}>
      <Segmented value={view} options={RESULTS_VIEWS} onChange={onView} />
      {view === 'mine' && <MyResults data={data} />}
      {view === 'all' && <AllResults data={data} collegeId={collegeId} />}
      {view === 'standings' && <PedStandings collegeId={collegeId} />}
    </View>
  );
}

function MyResults({ data }: { data: { heats?: PedHeat[] } | null }) {
  if (!data?.heats) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  if (!data.heats.length) {
    return (
      <Card>
        <Text style={s.title}>No results yet</Text>
        <Muted>Results of your athletes appear here while each heat runs and when it is finished. You also get a notification.</Muted>
      </Card>
    );
  }
  return (
    <>
      {data.heats.map((h) => (
        <HeatCard key={h.heatId} h={h} />
      ))}
    </>
  );
}

function HeatCard({ h, collegeId, showCollege }: { h: PedHeat; collegeId?: string | null; showCollege?: boolean }) {
  return (
    <Card style={{ gap: 6 }}>
      <View style={s.evHead}>
        <Text style={[s.title, { flex: 1 }]}>{heatTitle(h)}</Text>
        {h.live ? <Pill label="LIVE" tone="red" /> : null}
      </View>
      <Muted style={{ fontSize: 13 }}>
        {fmtDay(h.startAt)} · {fmtTime(h.startAt)}
      </Muted>
      <HeatRows h={h} collegeId={collegeId} showCollege={showCollege} />
    </Card>
  );
}

function HeatRows({ h, collegeId, showCollege }: { h: PedHeat; collegeId?: string | null; showCollege?: boolean }) {
  return (
    <>
      {[...h.entries].sort((a, b) => (a.place ?? 999) - (b.place ?? 999)).map((e) => (
        <EntryRow key={e.heatAthleteId} e={e} mine={!!collegeId && e.collegeId === collegeId} showCollege={showCollege} />
      ))}
      {h.category === 'combined' ? <Muted style={{ fontSize: 12 }}>Decathlon / heptathlon points are in Standings and on the public results page.</Muted> : null}
    </>
  );
}

function EntryRow({ e, mine, showCollege }: { e: PedHeatEntry; mine: boolean; showCollege?: boolean }) {
  const noShow = e.state !== 'REPORTED' && e.state !== 'NOT_REPORTED';
  const right = noShow ? e.state : e.mark || e.resultStatus || '—';
  return (
    <View style={[s.row, mine && s.mineRow]}>
      <Text style={s.place}>{e.place ? ordinal(e.place) : ''}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.name} numberOfLines={2}>
          {e.name}
        </Text>
        {showCollege && (e.collegeCode || e.bib) ? (
          <Muted style={{ fontSize: 12 }}>
            {[e.collegeCode, e.bib ? `Bib ${e.bib}` : null].filter(Boolean).join(' · ')}
            {mine ? '  ★ your college' : ''}
          </Muted>
        ) : null}
      </View>
      <Text style={[s.mark, noShow && { color: colors.red }]}>{right}</Text>
    </View>
  );
}

type Division = 'all' | 'men' | 'women';
const DIVISIONS: { key: Division; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'men', label: 'Men' },
  { key: 'women', label: 'Women' },
];
const STAGE_ORDER: Record<string, number> = { FINAL: 0, SEMI_FINAL: 1, HEATS: 2, QUALIFYING: 3 };

/** Every running or finished heat of the meet, one card per event (live first, then latest); tap to open */
function AllResults({ data, collegeId }: { data: { heats?: PedHeat[] } | null; collegeId?: string | null }) {
  const [division, setDivision] = useState<Division>('all');
  const [open, setOpen] = useState<Set<string>>(new Set());

  const events = useMemo(() => {
    const byEvent = new Map<string, { eventId: string; eventName: string; gender: string | null; latest: string; live: boolean; heats: PedHeat[] }>();
    for (const h of data?.heats || []) {
      const g = h.eventGender || null;
      if (division !== 'all' && g !== division && g !== 'mixed') continue;
      let ev = byEvent.get(h.eventId);
      if (!ev) {
        ev = { eventId: h.eventId, eventName: h.eventName, gender: g, latest: '', live: false, heats: [] };
        byEvent.set(h.eventId, ev);
      }
      ev.heats.push(h);
      if (h.live) ev.live = true;
      if (String(h.startAt || '') > ev.latest) ev.latest = String(h.startAt || '');
    }
    const list = [...byEvent.values()];
    for (const ev of list) ev.heats.sort((a, b) => (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9) || (a.heatNumber ?? 0) - (b.heatNumber ?? 0));
    // Running now first, then the latest
    return list.sort((a, b) => Number(b.live) - Number(a.live) || b.latest.localeCompare(a.latest));
  }, [data, division]);

  if (!data?.heats) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <Segmented value={division} options={DIVISIONS} onChange={setDivision} />
      {events.length === 0 && (
        <Card>
          <Text style={s.title}>No results yet</Text>
          <Muted>Every heat and final of the meet appears here, for all colleges: live while it runs, then the final results.</Muted>
        </Card>
      )}
      {events.map((ev) => {
        const isOpen = open.has(ev.eventId);
        const final = ev.heats.find((h) => h.stage === 'FINAL');
        const winner = final && !final.live ? final.entries.find((e) => e.place === 1) : null;
        return (
          <Card key={ev.eventId} style={{ gap: 6 }}>
            <Pressable onPress={() => toggle(ev.eventId)} accessibilityRole="button" style={s.evHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{ev.eventName}</Text>
                <Muted style={{ fontSize: 13 }}>
                  {ev.live ? 'On now · results so far' : final ? 'Final done' : `${ev.heats.length} ${ev.heats.length === 1 ? 'round' : 'heats'} done`}
                  {winner ? ` · 🥇 ${winner.name}${winner.collegeCode ? ` (${winner.collegeCode})` : ''}` : ''}
                </Muted>
              </View>
              {ev.live ? <Pill label="LIVE" tone="red" /> : null}
              <View style={isOpen ? { transform: [{ rotate: '180deg' }] } : undefined}>
                <Icon name="chevronDown" size={20} color={colors.navy} />
              </View>
            </Pressable>
            {isOpen &&
              ev.heats.map((h) => (
                <View key={h.heatId} style={{ gap: 4, marginTop: 6 }}>
                  <Text style={s.sub}>
                    {heatTitle(h).replace(`${h.eventName} · `, '')} · {h.live ? 'LIVE' : `${fmtDay(h.startAt)} ${fmtTime(h.startAt)}`}
                  </Text>
                  <HeatRows h={h} collegeId={collegeId} showCollege />
                </View>
              ))}
          </Card>
        );
      })}
    </>
  );
}

function PedStandings({ collegeId }: { collegeId?: string | null }) {
  const { data, loading, error } = useCachedFetch<LiveLeaderboard>('@aura/leaderboard', '/live/leaderboard', { pollMs: 30_000 });
  return <StandingsBody data={data} loading={loading} error={error} myCollegeId={collegeId} />;
}

const s = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 13, fontWeight: '900', color: colors.goldDeep },
  evHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: colors.border },
  mineRow: { backgroundColor: colors.goldSoft, borderRadius: 8 },
  place: { width: 36, fontWeight: '900', color: colors.goldDeep },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  mark: { fontWeight: '900', color: colors.navy, fontVariant: ['tabular-nums'] },
});

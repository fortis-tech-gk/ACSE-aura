'use client';
import React, { useMemo, useState } from 'react';
import type { PedHeat, PedHeatEntry } from '@/lib/athlete-app/ped-session';
import type { LiveLeaderboard } from '@/lib/athlete-app/types';
import { CACHE_KEYS, useCachedFetch } from '@/lib/athlete-app/hooks';
import { fmtDay, fmtTime, ordinal } from '@/lib/athlete-app/format';
import { Card, Icon, Muted, Pill, Segmented, colors } from '../ui';
import { StandingsBody } from '../Standings';
import { heatTitle } from './PedAttendance';

export type ResultsView = 'mine' | 'all' | 'standings';
export const RESULTS_VIEWS: { key: ResultsView; label: string }[] = [
  { key: 'mine', label: 'My college' },
  { key: 'all', label: 'All events' },
  { key: 'standings', label: 'Standings' },
];

const titleStyle: React.CSSProperties = { fontSize: 16, fontWeight: 900, color: colors.navy };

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Segmented value={view} options={RESULTS_VIEWS} onChange={onView} />
      {view === 'mine' && <MyResults data={data} />}
      {view === 'all' && <AllResults data={data} collegeId={collegeId} />}
      {view === 'standings' && <PedStandings collegeId={collegeId} />}
    </div>
  );
}

function MyResults({ data }: { data: { heats?: PedHeat[] } | null }) {
  if (!data?.heats) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  if (!data.heats.length) {
    return (
      <Card>
        <div style={titleStyle}>No results yet</div>
        <Muted>Results of your athletes appear here while each heat runs and when it is finished. You also get a notification.</Muted>
      </Card>
    );
  }
  return (
    <>
      {data.heats.map((h) => (
        <Card key={h.heatId} gap={6}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ ...titleStyle, flex: 1 }}>{heatTitle(h)}</div>
            {h.live ? <Pill label="LIVE" tone="red" /> : null}
          </div>
          <Muted style={{ fontSize: 13 }}>
            {fmtDay(h.startAt)} · {fmtTime(h.startAt)}
          </Muted>
          <HeatRows h={h} />
        </Card>
      ))}
    </>
  );
}

function HeatRows({ h, collegeId, showCollege }: { h: PedHeat; collegeId?: string | null; showCollege?: boolean }) {
  return (
    <>
      {[...h.entries]
        .sort((a, b) => (a.place ?? 999) - (b.place ?? 999))
        .map((e) => (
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
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '6px 4px',
        borderTop: `1px solid ${colors.border}`,
        background: mine ? colors.goldSoft : undefined,
        borderRadius: mine ? 8 : undefined,
      }}
    >
      <span style={{ width: 36, fontWeight: 900, color: colors.goldDeep }}>{e.place ? ordinal(e.place) : ''}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{e.name}</div>
        {showCollege && (e.collegeCode || e.bib) ? (
          <Muted style={{ fontSize: 12 }}>
            {[e.collegeCode, e.bib ? `Bib ${e.bib}` : null].filter(Boolean).join(' · ')}
            {mine ? '  ★ your college' : ''}
          </Muted>
        ) : null}
      </div>
      <span style={{ fontWeight: 900, color: noShow ? colors.red : colors.navy, fontVariantNumeric: 'tabular-nums' }}>{right}</span>
    </div>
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
    const byEvent = new Map<string, { eventId: string; eventName: string; latest: string; live: boolean; heats: PedHeat[] }>();
    for (const h of data?.heats || []) {
      const g = h.eventGender || null;
      if (division !== 'all' && g !== division && g !== 'mixed') continue;
      let ev = byEvent.get(h.eventId);
      if (!ev) {
        ev = { eventId: h.eventId, eventName: h.eventName, latest: '', live: false, heats: [] };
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
          <div style={titleStyle}>No results yet</div>
          <Muted>Every heat and final of the meet appears here, for all colleges: live while it runs, then the final results.</Muted>
        </Card>
      )}
      {events.map((ev) => {
        const isOpen = open.has(ev.eventId);
        const final = ev.heats.find((h) => h.stage === 'FINAL');
        const winner = final && !final.live ? final.entries.find((e) => e.place === 1) : null;
        return (
          <Card key={ev.eventId} gap={6}>
            <button
              type="button"
              onClick={() => toggle(ev.eventId)}
              aria-expanded={isOpen}
              style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%', font: 'inherit' }}
            >
              <div style={{ flex: 1 }}>
                <div style={titleStyle}>{ev.eventName}</div>
                <Muted style={{ fontSize: 13 }}>
                  {ev.live ? 'On now · results so far' : final ? 'Final done' : `${ev.heats.length} ${ev.heats.length === 1 ? 'round' : 'heats'} done`}
                  {winner ? ` · 🥇 ${winner.name}${winner.collegeCode ? ` (${winner.collegeCode})` : ''}` : ''}
                </Muted>
              </div>
              {ev.live ? <Pill label="LIVE" tone="red" /> : null}
              <span style={{ display: 'inline-flex', transform: isOpen ? 'rotate(180deg)' : undefined }}>
                <Icon name="chevronDown" size={20} color={colors.navy} />
              </span>
            </button>
            {isOpen &&
              ev.heats.map((h) => (
                <div key={h.heatId} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                  <div style={{ fontSize: 13, fontWeight: 900, color: colors.goldDeep }}>
                    {heatTitle(h).replace(`${h.eventName} · `, '')} · {h.live ? 'LIVE' : `${fmtDay(h.startAt)} ${fmtTime(h.startAt)}`}
                  </div>
                  <HeatRows h={h} collegeId={collegeId} showCollege />
                </div>
              ))}
          </Card>
        );
      })}
    </>
  );
}

function PedStandings({ collegeId }: { collegeId?: string | null }) {
  const { data, loading, error } = useCachedFetch<LiveLeaderboard>(CACHE_KEYS.leaderboard, '/live/leaderboard', { pollMs: 30_000 });
  return <StandingsBody data={data} loading={loading} error={error} myCollegeId={collegeId} />;
}

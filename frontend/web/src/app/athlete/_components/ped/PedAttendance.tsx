'use client';
import React from 'react';
import type { PedHeatEntry, PedUnit } from '@/lib/athlete-app/ped-session';
import { fmtDay, fmtTime, stageLabel } from '@/lib/athlete-app/format';
import { Card, Muted, Pill, SectionLabel, colors, useNow, type Tone } from '../ui';

const HEAT_OPEN = ['SCHEDULED', 'DELAYED', 'CALL_ROOM'];

export function heatTitle(h: { eventName: string; stage: string; heatNumber: number | null }): string {
  if (h.stage === 'FINAL') return `${h.eventName} · Final`;
  const stage = (stageLabel(h.stage) || 'Heats').replace(/s$/, '');
  return h.heatNumber ? `${h.eventName} · ${stage} ${h.heatNumber}` : `${h.eventName} · ${stage === 'Heat' ? 'Round 1' : stage}`;
}

/** Still to come or in the call room now */
function isOpen(u: PedUnit): boolean {
  if (u.mode === 'NOT_OPEN') return true;
  if (u.mode === 'ROLL_CALL') return u.status === 'ROLL_CALL_OPEN';
  return HEAT_OPEN.includes(u.status);
}

function stateTone(state: string, open: boolean): { label: string; tone: Tone } {
  switch (state) {
    case 'REPORTED':
      return { label: 'Reported', tone: 'green' };
    case 'NOT_REPORTED':
      return { label: 'Not reported', tone: open ? 'amber' : 'red' };
    case 'DNS':
      return { label: 'DNS', tone: 'red' };
    case 'SCRATCH':
    case 'SCRATCHED':
      return { label: 'Scratched', tone: 'grey' };
    case 'REPLACED':
      return { label: 'Reserve came in', tone: 'grey' };
    case 'NOT_ACCREDITED':
      return { label: 'Not accredited', tone: 'red' };
    case 'PAYMENT_PENDING':
      return { label: 'Payment pending', tone: 'red' };
    case 'NOT_ON_ROLL_CALL':
      return { label: 'Not on roll call', tone: 'red' };
    default:
      return { label: state.replace(/_/g, ' '), tone: 'grey' };
  }
}

function unitPill(u: PedUnit): { label: string; tone: Tone } {
  if (u.mode === 'NOT_OPEN') return { label: 'Roll call not open', tone: 'grey' };
  if (u.mode === 'ROLL_CALL') return u.status === 'ROLL_CALL_OPEN' ? { label: 'Roll call open', tone: 'gold' } : { label: 'Heats drawn', tone: 'green' };
  if (u.status === 'CALL_ROOM') return { label: 'Call room open', tone: 'gold' };
  if (u.status === 'ON_TRACK' || u.status === 'IN_PROGRESS') return { label: 'On track', tone: 'navy' };
  if (u.status === 'COMPLETED' || u.status === 'OFFICIAL') return { label: 'Finished', tone: 'green' };
  return { label: 'Scheduled', tone: 'grey' };
}

const rowStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: `1px solid ${colors.border}` };

function EntryRow({ e, open }: { e: PedHeatEntry; open: boolean }) {
  const st = stateTone(e.state, open);
  return (
    <div style={rowStyle}>
      <span style={{ width: 26, textAlign: 'center', fontWeight: 900, color: colors.muted }}>{e.lane ?? '·'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{e.name}</div>
        {e.bib != null ? <Muted style={{ fontSize: 12 }}>Bib {e.bib}</Muted> : null}
      </div>
      <Pill label={st.label} tone={st.tone} />
    </div>
  );
}

const NEEDS_ACTION = new Set(['NOT_REPORTED', 'NOT_ACCREDITED', 'PAYMENT_PENDING', 'NOT_ON_ROLL_CALL']);

function UnitCard({ u, now }: { u: PedUnit; now: number }) {
  const open = isOpen(u);
  const missing = u.entries.filter((e) => NEEDS_ACTION.has(e.state)).length;
  const mins = u.callRoomAt ? Math.round((new Date(u.callRoomAt).getTime() - now) / 60000) : null;
  const pill = unitPill(u);
  const urgent = open && missing > 0 && mins != null && mins <= 30;
  return (
    <Card gap={8} style={urgent ? { border: `2px solid ${colors.amber}` } : undefined}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 2 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>{heatTitle(u)}</div>
          <Muted style={{ fontSize: 13 }}>
            {u.callRoomAt ? `${fmtDay(u.callRoomAt)} · Call room ${fmtTime(u.callRoomAt)}${u.callRoomEstimated ? ' (approx.)' : ''}` : 'Time to be announced'}
            {open && mins != null && mins > 0 && mins <= 120 ? ` · in ${mins} min` : ''}
          </Muted>
        </div>
        <Pill label={pill.label} tone={pill.tone} />
      </div>
      {u.entries.map((e) => (
        <EntryRow key={e.heatAthleteId} e={e} open={open} />
      ))}
    </Card>
  );
}

export function PedAttendance({ data }: { data: { units?: PedUnit[] } | null }) {
  const now = useNow(30_000);
  if (!data?.units) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  const live = data.units.filter(isOpen);
  const done = data.units.filter((u) => !isOpen(u)).reverse();
  const missingSoon = live
    .filter((u) => u.callRoomAt && new Date(u.callRoomAt).getTime() - now < 60 * 60000)
    .reduce((n, u) => n + u.entries.filter((e) => NEEDS_ACTION.has(e.state)).length, 0);

  if (!data.units.length) {
    return (
      <Card>
        <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>Nothing to show yet</div>
        <Muted>
          Your athletes appear here once their events are on the schedule. You get alerts 30, 20 and 10 minutes before the call room for anyone who has not reported, and when the call room closes.
        </Muted>
      </Card>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {missingSoon > 0 ? (
        <Card style={{ background: colors.amberSoft }}>
          <span style={{ color: colors.amber, fontWeight: 900 }}>
            {missingSoon} athlete{missingSoon === 1 ? '' : 's'} not reported for call rooms in the next hour
          </span>
        </Card>
      ) : null}
      <Muted style={{ fontSize: 13 }}>First rounds use the event roll call; later rounds report heat by heat.</Muted>
      <SectionLabel>UPCOMING & LIVE</SectionLabel>
      {live.length ? live.map((u) => <UnitCard key={u.key} u={u} now={now} />) : <Muted>Nothing left to run.</Muted>}
      {done.length ? (
        <>
          <SectionLabel>DONE</SectionLabel>
          {done.map((u) => (
            <UnitCard key={u.key} u={u} now={now} />
          ))}
        </>
      ) : null}
    </div>
  );
}

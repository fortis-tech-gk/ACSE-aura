'use client';
import React from 'react';
import type { PedHeat } from '@/lib/athlete-app/ped-session';
import { fmtDay, fmtTime, ordinal } from '@/lib/athlete-app/format';
import { Card, Muted, colors } from '../ui';
import { heatTitle } from './PedAttendance';

export function PedResults({ data }: { data: { heats?: PedHeat[] } | null }) {
  if (!data?.heats) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  if (!data.heats.length) {
    return (
      <Card>
        <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>No results yet</div>
        <Muted>Results of your athletes appear here as soon as each heat is finished. You also get a notification.</Muted>
      </Card>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {data.heats.map((h) => (
        <Card key={h.heatId} gap={6}>
          <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>{heatTitle(h)}</div>
          <Muted style={{ fontSize: 13 }}>
            {fmtDay(h.startAt)} · {fmtTime(h.startAt)}
          </Muted>
          {[...h.entries]
            .sort((a, b) => (a.place ?? 999) - (b.place ?? 999))
            .map((e) => {
              const noShow = e.state !== 'REPORTED' && e.state !== 'NOT_REPORTED';
              const right = noShow ? e.state : e.mark || e.resultStatus || '—';
              return (
                <div key={e.heatAthleteId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: `1px solid ${colors.border}` }}>
                  <span style={{ width: 36, fontWeight: 900, color: colors.goldDeep }}>{e.place ? ordinal(e.place) : ''}</span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{e.name}</span>
                  <span style={{ fontWeight: 900, color: noShow ? colors.red : colors.navy, fontVariantNumeric: 'tabular-nums' }}>{right}</span>
                </div>
              );
            })}
          {h.category === 'combined' ? <Muted style={{ fontSize: 12 }}>Decathlon / heptathlon points are on the public results page.</Muted> : null}
        </Card>
      ))}
    </div>
  );
}

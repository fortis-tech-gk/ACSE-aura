'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { dayKey, fmtDay, fmtTime, kindLabel, stageLabel } from '@/lib/athlete-app/format';
import { isRemindable } from '@/lib/athlete-app/misc';
import { isPushOn } from '@/lib/athlete-app/push';
import { REMINDER_OFFSETS_MIN } from '@/lib/athlete-app/config';
import type { ScheduleEntry } from '@/lib/athlete-app/types';
import { AppHeader, Card, Icon, Muted, OfflineBanner, Pill, Screen, SectionLabel, colors } from '../../_components/ui';

function statusPill(e: ScheduleEntry) {
  if (e.reported) return <Pill label="Reported" icon="check" tone="green" />;
  switch (e.status) {
    case 'CALL_ROOM':
    case 'CALL_ROOM_OPEN':
      return <Pill label="Call room OPEN" tone="red" />;
    case 'ON_TRACK':
    case 'IN_PROGRESS':
      return <Pill label="In progress" tone="amber" />;
    case 'COMPLETED':
    case 'OFFICIAL':
      return <Pill label="Completed" tone="grey" />;
    case 'DELAYED':
      return <Pill label="Delayed" tone="amber" />;
    default:
      return <Pill label="Scheduled" tone="blue" />;
  }
}

export default function EventsScreen() {
  const { me, refreshing, refresh, offline, lastSyncedAt } = useAthleteSession();
  const schedule = me?.schedule || [];
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  useEffect(() => {
    isPushOn().then(setPushOn);
  }, []);

  const groups: { key: string; label: string; items: ScheduleEntry[] }[] = [];
  for (const e of schedule) {
    const k = dayKey(e.startAt || e.callRoomAt);
    let g = groups.find((x) => x.key === k);
    if (!g) {
      g = { key: k, label: k === 'tba' ? 'Time to be announced' : fmtDay(e.startAt || e.callRoomAt), items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }

  return (
    <Screen
      header={<AppHeader eyebrow="AURA Athletes" title="My Events" subtitle={`Reminders ${REMINDER_OFFSETS_MIN.join(', ')} min before each call room`} onRefresh={refresh} refreshing={refreshing} />}
    >
      <OfflineBanner offline={offline} lastSyncedAt={lastSyncedAt} />

      {schedule.length === 0 && (
        <Card>
          <Muted>No events found for you yet. If this looks wrong, contact your college PED.</Muted>
        </Card>
      )}

      {groups.map((g) => (
        <div key={g.key} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SectionLabel>{g.label}</SectionLabel>
          {g.items.map((e) => {
            const tag = e.isRelayReserve ? 'Relay reserve' : kindLabel(e.kind);
            const detail = [stageLabel(e.stage), e.heatNumber ? `Heat ${e.heatNumber}` : '', e.lane ? `Lane ${e.lane}` : '', e.relayLeg ? `Leg ${e.relayLeg}` : '']
              .filter(Boolean)
              .join(' · ');
            return (
              <Card key={e.key} gap={8}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div className="aa-event" style={{ flex: 1 }}>
                    {e.eventName}
                  </div>
                  {statusPill(e)}
                </div>
                {!!tag && <Pill label={tag} tone="gold" />}
                <Muted>
                  {e.category === 'combined'
                    ? 'Decathlon / heptathlon discipline — one group, no heats'
                    : `${detail || stageLabel(e.stage) || 'Event'}${!e.heatNumber && !e.lane ? ' · Heat & lane to be announced' : ''}`}
                </Muted>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="aa-time-box navy">
                    <div className="aa-time-label" style={{ color: colors.onNavyMuted }}>
                      CALL ROOM
                    </div>
                    <div className="aa-time-value" style={{ color: colors.goldBright }}>
                      {fmtTime(e.callRoomAt)}
                      {e.callRoomEstimated ? '*' : ''}
                    </div>
                  </div>
                  <div className="aa-time-box">
                    <div className="aa-time-label">START</div>
                    <div className="aa-time-value">{fmtTime(e.startAt)}</div>
                  </div>
                </div>
                {e.callRoomEstimated && <Muted style={{ fontSize: 12 }}>* Approximate — report 45 minutes before the start.</Muted>}
                {isRemindable(e) ? (
                  pushOn ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon name="bell" size={15} color={colors.green} />
                      <span style={{ color: colors.green, fontWeight: 800, fontSize: 13 }}>Reminders set</span>
                    </div>
                  ) : pushOn === false ? (
                    <Link href="/athlete/settings" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon name="bell" size={15} color={colors.amber} />
                      <span style={{ color: colors.amber, fontWeight: 800, fontSize: 13 }}>Turn on notifications to get reminders</span>
                    </Link>
                  ) : null
                ) : e.kind === 'reserve' || e.isRelayReserve ? (
                  <Muted style={{ fontSize: 12 }}>No reminders for reserve entries — your team manager will call you if needed.</Muted>
                ) : null}
              </Card>
            );
          })}
        </div>
      ))}
    </Screen>
  );
}

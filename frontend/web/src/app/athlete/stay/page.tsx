'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { fmtTime } from '@/lib/athlete-app/format';
import { AppHeader, Card, Icon, Muted, OfflineBanner, Pill, Screen, SectionLabel, colors, useRequireAthlete } from '../_components/ui';

const MEALS: { key: string; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' },
  { key: 'LUNCH', label: 'Lunch' },
  { key: 'SNACKS', label: 'Snacks' },
  { key: 'DINNER', label: 'Dinner' },
];

export default function StayScreen() {
  const { status, me, refreshing, refresh, offline, lastSyncedAt } = useAthleteSession();
  useRequireAthlete(status);
  const hostel = me?.hostel;
  const claimed = new Map((me?.meals.claimed || []).map((m) => [m.mealType, m.at]));

  return (
    <Screen header={<AppHeader back="More" eyebrow="AURA Athletes" title="Stay & Meals" onRefresh={refresh} refreshing={refreshing} />}>
      <OfflineBanner offline={offline} lastSyncedAt={lastSyncedAt} />

      <Card gap={8}>
        <SectionLabel>Accommodation</SectionLabel>
        {hostel ? (
          <>
            <div style={{ fontSize: 21, fontWeight: 900, color: colors.navy }}>{hostel.name || 'Hostel allotted'}</div>
            <Muted>{hostel.room || hostel.roomRange || 'Room details at the hostel desk'}</Muted>
            {!!hostel.notes && <Muted>{hostel.notes}</Muted>}
            <Pill
              icon={hostel.checkedIn ? 'check' : 'info'}
              label={hostel.checkedIn ? `Checked in${hostel.checkedInAt ? ` at ${fmtTime(hostel.checkedInAt)}` : ''}` : 'Not checked in yet — show your pass to the warden'}
              tone={hostel.checkedIn ? 'green' : 'amber'}
            />
          </>
        ) : (
          <Muted>Accommodation has not been allotted to your college yet. Your team manager will be informed.</Muted>
        )}
      </Card>

      <Card gap={10}>
        <SectionLabel>Today’s meals</SectionLabel>
        <Muted>Show your pass QR at the dining hall. Each meal can be claimed once per day.</Muted>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {MEALS.map((m) => {
            const at = claimed.get(m.key);
            return (
              <div
                key={m.key}
                style={{ borderRadius: 14, border: `1px solid ${at ? '#a8e2c5' : colors.border}`, padding: 12, background: at ? colors.greenSoft : '#fbf8f1', display: 'flex', flexDirection: 'column', gap: 4 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="food" size={18} color={at ? colors.green : colors.goldDeep} />
                  <span style={{ fontSize: 15, fontWeight: 800 }}>{m.label}</span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, marginTop: 2, color: at ? colors.green : colors.muted }}>{at ? `Claimed ${fmtTime(at)}` : 'Not claimed'}</span>
              </div>
            );
          })}
        </div>
      </Card>
    </Screen>
  );
}

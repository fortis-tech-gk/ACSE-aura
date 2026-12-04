'use client';
/* eslint-disable @next/next/no-img-element -- the athlete photo is a signed storage URL; logos are static */
import React from 'react';
import Link from 'next/link';
import QRCode from 'react-qr-code';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { fmtDay, fmtTime, minutesUntil, stageLabel } from '@/lib/athlete-app/format';
import { isRemindable } from '@/lib/athlete-app/misc';
import { usePhotoSrc } from '@/lib/athlete-app/offline';
import { AppHeader, Card, Icon, Muted, OfflineBanner, Pill, Screen, SectionLabel, colors, useNow } from '../../_components/ui';
import { NotifyCard } from '../../_components/NotifyCard';

export default function PassScreen() {
  const { me, refreshing, refresh, offline, lastSyncedAt, loginExpired, token } = useAthleteSession();
  const now = useNow();
  // Saved copy on the device when there is one, so the photo shows with no network
  const photo = usePhotoSrc(me?.athlete.photoUrl);
  if (!me) {
    return (
      <Screen header={<AppHeader eyebrow="AURA Athletes" title="My Pass" />}>
        <Muted>Loading your pass…</Muted>
      </Screen>
    );
  }
  const a = me.athlete;
  const accredited = a.accreditationStatus === 'ACCREDITED';
  const next = me.schedule.find((e) => isRemindable(e) && e.callRoomAt && new Date(e.callRoomAt).getTime() > now - 30 * 60000);
  const mins = next ? minutesUntil(next.callRoomAt, now) : null;
  const firstName = a.name.split(' ')[0];

  return (
    <Screen
      className="aa-pass-wide"
      header={
        <AppHeader
          eyebrow="AURA Athletes"
          title={`Hi, ${firstName.charAt(0)}${firstName.slice(1).toLowerCase()}`}
          subtitle="Your pass for Dr. ACS AURA 2026"
          onRefresh={refresh}
          refreshing={refreshing}
        />
      }
    >
      <OfflineBanner offline={offline} lastSyncedAt={lastSyncedAt} />
      {loginExpired && (
        <Link href="/athlete/login" className="aa-banner">
          <Icon name="warning" size={18} color={colors.amber} />
          <span style={{ flex: 1 }}>Your login has expired. Your pass below still works — tap to log in again when you have internet, to get schedule updates.</span>
        </Link>
      )}

      <div className="aa-pass-grid">
        <div className="aa-pass-col">
          {/* Digital ID card */}
          <div className="aa-idcard">
            <div className="aa-idcard-top">
              <img src="/aura-athletes/acs-logo.png" className="aa-idcard-logo" alt="" />
              <div style={{ flex: 1, textAlign: 'center' }}>
                <div className="aa-idcard-dr">DR. ACS</div>
                <div className="aa-idcard-aura">AURA 2026</div>
              </div>
              <img src="/aura-athletes/vtu-logo.png" className="aa-idcard-logo" alt="" />
            </div>

            <div className="aa-identity">
              {photo ? (
                <img src={photo} className="aa-photo" alt={`Photo of ${a.name}`} />
              ) : (
                <div className="aa-photo">
                  <Icon name="person" size={44} color={colors.muted} />
                </div>
              )}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <div className="aa-role">ATHLETE</div>
                <div className="aa-name">{a.name}</div>
                <div className="aa-college">{a.college?.name}</div>
              </div>
            </div>

            <div className="aa-bib-row">
              <div className="aa-bib">
                <div className="aa-bib-label">BIB NUMBER</div>
                <div className="aa-bib-value" aria-label={`Bib number ${a.bibNumber ?? 'not assigned'}`}>
                  {a.bibNumber ?? '—'}
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <Meta label="USN" value={a.usn} />
                <div style={{ display: 'flex', gap: 10 }}>
                  <Meta label="Division" value={a.gender === 'women' ? 'Women' : 'Men'} />
                  <Meta label="Blood" value={a.bloodGroup || '—'} />
                </div>
              </div>
            </div>

            <div className="aa-card-foot">
              <Pill label={accredited ? 'Accredited' : 'Not yet accredited'} icon={accredited ? 'verified' : 'info'} tone={accredited ? 'green' : 'amber'} />
              <span className="aa-foot-dates">07 – 10 DEC 2026</span>
            </div>
          </div>
        </div>

        <div className="aa-pass-col">
          <NotifyCard token={token} />

          {next && (
            <>
              <SectionLabel>Next call room</SectionLabel>
              <Link href="/athlete/events" className="aa-next">
                <div className="aa-next-time">
                  <div style={{ color: colors.onNavyMuted, fontSize: 9, fontWeight: 900, letterSpacing: 1.5 }}>REPORT BY</div>
                  <div style={{ color: colors.goldBright, fontSize: 19, fontWeight: 900, marginTop: 2 }}>{fmtTime(next.callRoomAt)}</div>
                  <div style={{ color: '#fff', fontSize: 11, fontWeight: 700, marginTop: 1 }}>{fmtDay(next.callRoomAt)}</div>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 900, color: colors.navy }}>{next.eventName}</div>
                  <Muted style={{ fontSize: 13 }}>
                    {[stageLabel(next.stage), next.heatNumber ? `Heat ${next.heatNumber}` : '', next.lane ? `Lane ${next.lane}` : ''].filter(Boolean).join(' · ') || 'Heat to be announced'}
                    {next.callRoomEstimated ? ' · approx.' : ''}
                  </Muted>
                  {mins !== null && (
                    <Pill
                      label={mins > 0 ? `in ${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`}` : 'Call room time now'}
                      icon="clock"
                      tone={mins <= 10 ? 'red' : mins <= 30 ? 'amber' : 'gold'}
                    />
                  )}
                </div>
                <Icon name="chevron" size={22} color={colors.muted} />
              </Link>
            </>
          )}

          <SectionLabel>Scan code</SectionLabel>
          <Card style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div className="aa-qr-wrap">
              <QRCode value={a.qrToken} size={200} level="M" fgColor={colors.navy} />
            </div>
            <Muted style={{ textAlign: 'center' }}>Show this at meals, the hostel and the call room. Your printed ID card has the same code.</Muted>
          </Card>
        </div>
      </div>
    </Screen>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="aa-meta-label">{label}</div>
      <div className="aa-meta-value">{value}</div>
    </div>
  );
}

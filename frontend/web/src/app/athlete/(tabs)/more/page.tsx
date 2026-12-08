'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { MEET, SHARE_MESSAGE } from '@/lib/athlete-app/config';
import { VENUE, VENUE_DIRECTIONS_URL } from '@/lib/athlete-app/misc';
import { AppHeader, Card, Icon, ListRow, Muted, Screen, colors } from '../../_components/ui';

export default function MoreScreen() {
  const { me } = useAthleteSession();
  const meals = me?.meals.claimed.length ?? 0;
  const [copied, setCopied] = useState(false);

  /** Phone share sheet (WhatsApp etc.); desktop browsers without it get the links copied instead */
  async function shareApp() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'AURA Athletes app', text: SHARE_MESSAGE });
      } catch {
        /* closed the share sheet */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(SHARE_MESSAGE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy these links:', SHARE_MESSAGE);
    }
  }

  return (
    <Screen header={<AppHeader eyebrow="AURA Athletes" title="More" />}>
      <Link href="/athlete/emergency" className="aa-sos" aria-label="Report an injury or health issue, call 108">
        <div className="aa-sos-icon">
          <Icon name="medical" size={22} color={colors.red} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Injury or health issue?</div>
          <div style={{ color: '#ffe3e0', fontSize: 13, fontWeight: 700, marginTop: 1 }}>Report it · call 108 ambulance</div>
        </div>
        <Icon name="chevron" size={20} color="#fff" />
      </Link>

      <Card className="flush">
        <ListRow icon="calendar" title="Order of Events" subtitle="Full schedule, MQS, VTU and national records" href="/athlete/order-of-events" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="run" title="March Past Order" subtitle="Order of the 134 colleges at the opening ceremony" href="/athlete/march-past" />
      </Card>

      <Card className="flush">
        <ListRow icon="rules" title="Rules & Code of Conduct" subtitle="Meet rules, dress code, hostel and discipline" href="/athlete/rules" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="support" title="Technical Help" subtitle="Report any problem with this app" href="/athlete/help" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="star" title="Give Feedback" subtitle="Rate the app and tell us what to improve" href="/athlete/feedback" />
      </Card>

      <Card className="flush">
        <ListRow icon="food" title="Meals" subtitle={`${meals}/4 meals today`} href="/athlete/stay" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="medal" title="Certificate" subtitle="Certificate of Participation — available after the meet" href="/athlete/certificate" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="location" title="Directions to venue" subtitle={`${VENUE.name}, Kambipura`} href={VENUE_DIRECTIONS_URL} external />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="settings" title="Settings" subtitle="Reminders, notifications, refresh, log out" href="/athlete/settings" />
      </Card>

      <Card className="flush">
        <ListRow
          icon="share"
          title="Share the app"
          subtitle={copied ? 'Links copied — paste them in WhatsApp' : 'Send the Android download, Google Play and iPhone links to a teammate'}
          onPress={shareApp}
        />
      </Card>

      <div className="aa-meet-card">
        <div style={{ color: colors.goldBright, fontFamily: 'var(--display)', fontWeight: 700, fontSize: 12, letterSpacing: 5 }}>DR. ACS</div>
        <div style={{ color: colors.goldBright, fontFamily: 'var(--display)', fontWeight: 900, fontSize: 28, letterSpacing: 2 }}>AURA 2026</div>
        <Muted style={{ color: colors.onNavyMuted, fontSize: 13 }}>{MEET.subtitle}</Muted>
        <Muted style={{ color: colors.onNavyMuted, fontSize: 13 }}>
          {MEET.dates} · {MEET.venue}
        </Muted>
      </div>
    </Screen>
  );
}

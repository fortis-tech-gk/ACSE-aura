'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { AppHeader, Card, Icon, Muted, Screen, colors, useRequireAthlete } from '../_components/ui';

const titleStyle: React.CSSProperties = { fontFamily: 'var(--display)', fontWeight: 700, fontSize: 18, color: colors.navy, textAlign: 'center', marginTop: 4 };
const center: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '24px 16px', textAlign: 'center' };

/**
 * The digital Certificate of Participation was withdrawn on 12 Dec 2026: every athlete was given
 * the signed printed certificate at the meet. Kept as a page so old links still land somewhere.
 */
export default function CertificateScreen() {
  const { status } = useAthleteSession();
  useRequireAthlete(status);

  return (
    <Screen header={<AppHeader back="More" eyebrow="AURA Athletes" title="Certificate" />}>
      <Card style={center}>
        <Icon name="medal" size={44} color={colors.gold} />
        <div style={titleStyle}>Certificate of Participation</div>
        <Muted>Your signed Certificate of Participation was given to you in print at Dr. ACS-AURA 2026. There is no digital certificate.</Muted>
        <Muted>If you did not receive yours, please contact your college Physical Education Director.</Muted>
      </Card>
    </Screen>
  );
}

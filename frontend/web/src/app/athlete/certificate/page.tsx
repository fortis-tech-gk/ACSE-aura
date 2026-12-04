'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { CACHE_KEYS, useCachedFetch } from '@/lib/athlete-app/hooks';
import { notify } from '@/lib/athlete-app/misc';
import { certificateHtml, type CertificateData } from '@/lib/certificate-template';
import { AppHeader, Button, Card, Icon, Muted, OfflineBanner, Screen, colors, useRequireAthlete } from '../_components/ui';

type CertResponse = { available: true; certificate: CertificateData } | { available: false; reason: 'NOT_FINISHED' | 'NOT_PARTICIPATED'; meetEndDate: string };

const titleStyle: React.CSSProperties = { fontFamily: 'var(--display)', fontWeight: 700, fontSize: 18, color: colors.navy, textAlign: 'center', marginTop: 4 };
const center: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '24px 16px', textAlign: 'center' };

export default function CertificateScreen() {
  const { status, token } = useAthleteSession();
  useRequireAthlete(status);
  // Cached: once the certificate has been fetched it can be created again offline
  const { data, loading, offline, savedAt, error, reload } = useCachedFetch<CertResponse>(CACHE_KEYS.certificate, '/athlete/certificate', { token, enabled: !!token });

  /** Opens the certificate as a page and the print dialog, where it can be saved as a PDF (iPhone: Share → Save to Files) */
  function download() {
    if (!data || !data.available) return;
    const origin = window.location.origin;
    const html = certificateHtml(data.certificate, { vtuLogo: `${origin}/aura-athletes/vtu-logo.png`, hostLogo: `${origin}/aura-athletes/acs-logo.png` }).replace(
      '</body>',
      '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},700)})</script></body>'
    );
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const w = window.open(url, '_blank');
    if (!w) notify('Could not open the certificate', 'Allow pop-ups for this site and try again.');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <Screen header={<AppHeader back="More" eyebrow="AURA Athletes" title="Certificate" onRefresh={reload} refreshing={loading} />}>
      <OfflineBanner offline={offline} lastSyncedAt={savedAt} />

      {error ? (
        <Card style={center}>
          <Muted>{error}</Muted>
          <Button title="Try again" onPress={reload} variant="secondary" />
        </Card>
      ) : !data ? (
        <Card style={center}>
          <Muted>Checking your certificate…</Muted>
        </Card>
      ) : data.available ? (
        <Card style={center}>
          <Icon name="medal" size={44} color={colors.gold} />
          <div style={titleStyle}>Certificate of Participation</div>
          <Muted>{data.certificate.athleteName}</Muted>
          <Muted>{data.certificate.collegeName}</Muted>
          <Button title="Download certificate (PDF)" icon="print" variant="gold" onPress={download} style={{ marginTop: 8 }} />
          <Muted style={{ fontSize: 12 }}>Opens the certificate with the print dialog — choose “Save as PDF” (iPhone: Share → Save to Files).</Muted>
        </Card>
      ) : data.reason === 'NOT_FINISHED' ? (
        <Card style={center}>
          <Icon name="lock" size={40} color={colors.navy} />
          <div style={titleStyle}>Available after the meet</div>
          <Muted>Your Certificate of Participation will appear here once Dr. ACS-AURA 2026 is over. Open the app again after the meet to download it.</Muted>
        </Card>
      ) : (
        <Card style={center}>
          <Icon name="info" size={40} color={colors.navy} />
          <div style={titleStyle}>No certificate for this athlete</div>
          <Muted>Certificates are issued to athletes who took part in at least one event. If you competed and this is wrong, please contact the Registration Desk.</Muted>
        </Card>
      )}
    </Screen>
  );
}

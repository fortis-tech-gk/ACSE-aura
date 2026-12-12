import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Redirect } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { AppHeader, Card, Icon, Muted, Screen, colors, fonts } from '@/components/ui';

/**
 * The digital Certificate of Participation was withdrawn on 12 Dec 2026: every athlete was given
 * the signed printed certificate at the meet. Kept as a screen so old links still land somewhere.
 */
export default function CertificateScreen() {
  const { status } = useAthleteSession();
  if (status === 'signedOut') return <Redirect href="/login" />;

  return (
    <Screen edges={['bottom']} header={<AppHeader back="More" eyebrow="AURA Athletes" title="Certificate" />}>
      <Card style={s.center}>
        <Icon name="medal" size={44} color={colors.gold} />
        <Text style={s.title}>Certificate of Participation</Text>
        <Muted style={s.text}>
          Your signed Certificate of Participation was given to you in print at Dr. ACS-AURA 2026. There is no digital certificate.
        </Muted>
        <Muted style={s.text}>If you did not receive yours, please contact your college Physical Education Director.</Muted>
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  title: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.navy, textAlign: 'center', marginTop: 4 },
  text: { textAlign: 'center' },
});

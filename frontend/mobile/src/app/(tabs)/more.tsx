import React from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { MEET, SHARE_MESSAGE } from '@/lib/config';
import { VENUE, openVenueDirections } from '@/lib/venue';
import { AppHeader, Card, Icon, ListRow, Muted, Screen, colors, fonts } from '@/components/ui';

function shareApp() {
  Share.share({ title: 'AURA Athletes app', message: SHARE_MESSAGE }).catch(() => {});
}

export default function MoreScreen() {
  const { me } = useAthleteSession();
  const meals = me?.meals.claimed.length ?? 0;
  return (
    <Screen header={<AppHeader eyebrow="AURA Athletes" title="More" />}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Report an injury or health issue, call 108"
        onPress={() => router.push('/emergency')}
        style={({ pressed }) => [s.sos, pressed && { opacity: 0.88 }]}
      >
        <View style={s.sosIcon}>
          <Icon name="medical" size={22} color={colors.red} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.sosTitle}>Injury or health issue?</Text>
          <Text style={s.sosSub}>Report it · call 108 ambulance</Text>
        </View>
        <Icon name="chevron" size={20} color="#fff" />
      </Pressable>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListRow icon="trophy" title="Medal Winners" subtitle="Top 3 of every event · save as PDF" onPress={() => router.push('/medal-winners' as any)} />
        <ListRow icon="calendar" title="Order of Events" subtitle="Full schedule, MQS, VTU and national records" onPress={() => router.push('/order-of-events')} />
        <View style={s.divider} />
        <ListRow icon="run" title="March Past Order" subtitle="Order of the 134 colleges at the opening ceremony" onPress={() => router.push('/march-past')} />
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListRow icon="rules" title="Rules & Code of Conduct" subtitle="Meet rules, dress code, hostel and discipline" onPress={() => router.push('/rules')} />
        <View style={s.divider} />
        <ListRow icon="support" title="Technical Help" subtitle="Report any problem with this app" onPress={() => router.push('/help')} />
        <View style={s.divider} />
        <ListRow icon="star" title="Give Feedback" subtitle="Rate the app and tell us what to improve" onPress={() => router.push('/feedback' as any)} />
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListRow icon="food" title="Meals" subtitle={`${meals}/4 meals today`} onPress={() => router.push('/stay')} />
        <View style={s.divider} />
        <ListRow icon="medal" title="Certificate" subtitle="Certificate of Participation — available after the meet" onPress={() => router.push('/certificate')} />
        <View style={s.divider} />
        <ListRow icon="location" title="Directions to venue" subtitle={`${VENUE.name}, Kambipura`} onPress={openVenueDirections} />
        <View style={s.divider} />
        <ListRow icon="settings" title="Settings" subtitle="Reminders, notifications, refresh, log out" onPress={() => router.push('/settings')} />
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListRow icon="share" title="Share the app" subtitle="Send the Android download, Google Play and iPhone links to a teammate" onPress={shareApp} />
      </Card>

      <View style={s.meet}>
        <Text style={s.meetDr}>DR. ACS</Text>
        <Text style={s.meetAura}>AURA 2026</Text>
        <Muted style={s.meetText}>{MEET.subtitle}</Muted>
        <Muted style={s.meetText}>
          {MEET.dates} · {MEET.venue}
        </Muted>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 70 },
  sos: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.red, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 3, borderBottomColor: '#8e1b1b' },
  sosIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  sosTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  sosSub: { color: '#ffe3e0', fontSize: 13, fontWeight: '700', marginTop: 1 },
  meet: { alignItems: 'center', backgroundColor: colors.navy, borderRadius: 20, padding: 18, gap: 2, borderBottomWidth: 3, borderBottomColor: colors.gold },
  meetDr: { color: colors.goldBright, fontFamily: fonts.displayBold, fontSize: 12, letterSpacing: 5 },
  meetAura: { color: colors.goldBright, fontFamily: fonts.display, fontSize: 28, letterSpacing: 2 },
  meetText: { color: colors.onNavyMuted, textAlign: 'center', fontSize: 13 },
});

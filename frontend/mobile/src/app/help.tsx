import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { MEET_CONTACTS, PRIMARY_TECH_CONTACT, TECH_TEAM } from '@/lib/meet-info';
import { openWhatsApp } from '@/lib/phone';
import { ContactRow } from '@/components/ContactCard';
import { AppHeader, Button, Card, Icon, Muted, Screen, SectionLabel, colors } from '@/components/ui';

const PROBLEMS = [
  'Cannot log in, or the app logs you out',
  'Wrong name, photo, college or events on your pass',
  'QR not scanning at the food counter, hostel or call room',
  'Schedule, call room time or results look wrong',
  'Reminders or notifications not arriving',
];

/** Technical assistance: who to tell about app problems. Open to everyone, logged in or not. */
export default function HelpScreen() {
  const { me } = useAthleteSession();
  const a = me?.athlete;
  const primary = PRIMARY_TECH_CONTACT;
  // Pre-filled WhatsApp message, so the tech team can look the athlete up straight away
  const message = a
    ? `AURA Athletes app issue\nName: ${a.name}\nBib: ${a.bibNumber ?? '-'}\nCollege: ${a.college?.name ?? '-'}\nProblem: `
    : 'AURA Athletes app issue\nName:\nBib:\nCollege:\nProblem: ';

  return (
    <Screen edges={['bottom']} header={<AppHeader back eyebrow="AURA Athletes" title="Technical Help" subtitle="Something wrong with the app? Tell us." />}>
      <Card style={{ gap: 10 }}>
        <View style={s.head}>
          <View style={s.headIcon}>
            <Icon name="support" size={22} color={colors.goldBright} />
          </View>
          <Text style={s.headTitle}>Report any app problem to the technical team</Text>
        </View>
        {PROBLEMS.map((p) => (
          <View key={p} style={s.bullet}>
            <View style={s.dot} />
            <Text style={s.bulletText}>{p}</Text>
          </View>
        ))}
        <Muted style={{ fontSize: 13 }}>
          Send your name, bib number, college and a screenshot of the problem on WhatsApp, or call.
        </Muted>
        {primary ? (
          <Button
            title={`WhatsApp ${primary.name.split(' ')[0] || 'the tech team'}`}
            icon="chat"
            variant="gold"
            onPress={() => openWhatsApp(primary.phone, message)}
          />
        ) : null}
      </Card>

      <SectionLabel>Technical team</SectionLabel>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {TECH_TEAM.map((c, i) => (
          <View key={c.role}>
            {i > 0 ? <View style={s.divider} /> : null}
            <ContactRow contact={c} whatsapp whatsappText={message} />
          </View>
        ))}
      </Card>

      <Card style={s.notice}>
        <Icon name="info" size={20} color={colors.blue} />
        <Text style={s.noticeText}>
          To change your events, a reserve or relay runners, contact your college PED. For an injury or health problem use{' '}
          <Text style={s.link} onPress={() => router.push('/emergency')}>
            Emergency
          </Text>
          .
        </Text>
      </Card>

      <SectionLabel>Meet helpdesk & committees</SectionLabel>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {MEET_CONTACTS.map((c, i) => (
          <View key={`${c.role}-${c.name}`}>
            {i > 0 ? <View style={s.divider} /> : null}
            <ContactRow contact={c} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1, fontSize: 16, fontWeight: '900', color: colors.navy },
  bullet: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingLeft: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold, marginTop: 8 },
  bulletText: { flex: 1, fontSize: 14.5, color: colors.text, lineHeight: 21 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 16 },
  notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.blueSoft, borderColor: colors.blueSoft },
  noticeText: { flex: 1, fontSize: 13.5, color: colors.blue, lineHeight: 19, fontWeight: '600' },
  link: { fontWeight: '900', textDecorationLine: 'underline' },
});

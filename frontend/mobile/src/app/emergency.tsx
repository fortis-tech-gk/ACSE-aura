import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAthleteSession } from '@/lib/athlete-session';
import { MEDICAL_CONTACT, SECURITY_CONTACT } from '@/lib/meet-info';
import { callNumber } from '@/lib/phone';
import { VENUE } from '@/lib/venue';
import { ContactRow } from '@/components/ContactCard';
import { AppHeader, Card, Icon, Muted, Screen, SectionLabel, colors } from '@/components/ui';

const CALL_108_SIGNS = 'Unconscious or fainted · trouble breathing · chest pain · head or neck injury · heavy bleeding · fits / seizure · suspected fracture · collapse from heat';

/** Report an injury or health issue: one big "Call 108" button, then the meet's medical contacts. */
export default function EmergencyScreen() {
  const { me } = useAthleteSession();
  const a = me?.athlete;

  return (
    <Screen edges={['bottom']} header={<AppHeader back eyebrow="Health & Safety" title="Injury or Health Issue" subtitle="Get help fast — for yourself or someone near you." />}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Call 108 ambulance"
        onPress={() => callNumber('108')}
        style={({ pressed }) => [s.sos, pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] }]}
      >
        <View style={s.sosIcon}>
          <Icon name="phone" size={30} color={colors.red} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.sosTitle}>Call 108</Text>
          <Text style={s.sosSub}>Free ambulance · medical emergency</Text>
        </View>
      </Pressable>

      <Card style={{ gap: 8 }}>
        <Text style={s.cardTitle}>Call 108 right away if someone is:</Text>
        <Muted>{CALL_108_SIGNS}</Muted>
        <Text style={[s.cardTitle, { marginTop: 6 }]}>Tell them</Text>
        <Text style={s.tell}>
          Location: {VENUE.name}, {VENUE.address}
        </Text>
        {a ? (
          <Text style={s.tell}>
            Athlete: {a.name}
            {a.bibNumber ? ` · Bib ${a.bibNumber}` : ''}
            {a.bloodGroup ? ` · Blood group ${a.bloodGroup}` : ''}
            {a.college ? `\n${a.college.name}` : ''}
          </Text>
        ) : null}
        <Muted style={{ fontSize: 13 }}>Then inform the medical team below and your college PED / team manager.</Muted>
      </Card>

      <SectionLabel>Injury or feeling unwell at the venue</SectionLabel>
      <Card style={{ gap: 10 }}>
        {[
          'Stop competing or training. Do not continue on an injury.',
          'Go to the first-aid / medical post at the ground, or ask any technical official or volunteer to call the medical team.',
          'Call the Medical / First Aid Committee (below) and tell them where you are.',
          'Inform your college PED / team manager, and the call room if you will miss your event.',
        ].map((t, i) => (
          <View key={t} style={s.step}>
            <Text style={s.stepNo}>{i + 1}</Text>
            <Text style={s.stepText}>{t}</Text>
          </View>
        ))}
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ContactRow contact={MEDICAL_CONTACT} />
        <View style={s.divider} />
        <ContactRow contact={SECURITY_CONTACT} />
        <View style={s.divider} />
        <ContactRow contact={{ role: 'Police · all emergencies', name: 'Emergency 112', phone: '112' }} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  sos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: colors.red,
    borderRadius: 20,
    padding: 20,
    borderBottomWidth: 4,
    borderBottomColor: '#8e1b1b',
  },
  sosIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  sosTitle: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: 0.5 },
  sosSub: { color: '#ffe3e0', fontSize: 14, fontWeight: '700', marginTop: 2 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: colors.navy },
  tell: { fontSize: 14, color: colors.text, lineHeight: 20, fontWeight: '600' },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNo: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.goldSoft, color: colors.goldDeep, textAlign: 'center', lineHeight: 24, fontWeight: '900', fontSize: 13, overflow: 'hidden' },
  stepText: { flex: 1, fontSize: 14.5, color: colors.text, lineHeight: 21 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 16 },
});

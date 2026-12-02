import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { RULES } from '@/lib/meet-info';
import { acceptRules } from '@/lib/rules-ack';
import { AppHeader, Button, Card, Icon, Muted, Screen, colors } from '@/components/ui';

/**
 * Rules, regulations & code of conduct (from the official meet instructions).
 * `?first=1`: shown once after login — no Back, ends with "I have read and agree".
 * Otherwise opened from More, read-only.
 */
export default function RulesScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const { status } = useAthleteSession();
  const [saving, setSaving] = useState(false);
  const gate = first === '1';

  if (gate && status === 'signedOut') return <Redirect href="/login" />;

  async function agree() {
    setSaving(true);
    await acceptRules();
    router.replace('/pass');
  }

  return (
    <Screen
      edges={['bottom']}
      header={
        <AppHeader
          back={gate ? undefined : 'More'}
          eyebrow="Dr. ACS AURA 2026"
          title="Rules & Code of Conduct"
          subtitle={gate ? 'Please read before you continue' : 'Official meet instructions'}
        />
      }
    >
      {gate ? (
        <Card style={s.intro}>
          <Icon name="rules" size={22} color={colors.goldDeep} />
          <Text style={s.introText}>Welcome! These are the rules every athlete agrees to follow during the meet. You can read them again any time from More → Rules.</Text>
        </Card>
      ) : null}

      {RULES.map((sec, i) => (
        <Card key={sec.title} style={{ gap: 10 }}>
          <View style={s.secHead}>
            <Text style={s.secNo}>{i + 1}</Text>
            <Text style={s.secTitle}>{sec.title}</Text>
          </View>
          {sec.items.map((t) => (
            <View key={t} style={s.item}>
              <View style={s.dot} />
              <Text style={s.itemText}>{t}</Text>
            </View>
          ))}
        </Card>
      ))}

      <Card style={s.tech}>
        <Icon name="support" size={20} color={colors.blue} />
        <Text style={s.techText}>
          Problem with this app? Report it to the technical team:{' '}
          <Text style={s.link} onPress={() => router.push('/help')}>
            Technical Help
          </Text>
          .
        </Text>
      </Card>

      {gate ? (
        <View style={{ gap: 8 }}>
          <Button title="I have read and agree" icon="check" variant="gold" onPress={agree} loading={saving} />
          <Muted style={{ textAlign: 'center', fontSize: 12.5 }}>Breaking these rules may lead to action by the Organising Committee.</Muted>
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  intro: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.goldSoft, borderColor: colors.goldSoft },
  introText: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 20, fontWeight: '600' },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  secNo: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.navy, color: colors.goldBright, textAlign: 'center', lineHeight: 26, fontWeight: '900', fontSize: 13, overflow: 'hidden' },
  secTitle: { flex: 1, fontSize: 17, fontWeight: '900', color: colors.navy },
  item: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingLeft: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold, marginTop: 8 },
  itemText: { flex: 1, fontSize: 14.5, color: colors.text, lineHeight: 21 },
  tech: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.blueSoft, borderColor: colors.blueSoft },
  techText: { flex: 1, fontSize: 13.5, color: colors.blue, lineHeight: 19, fontWeight: '600' },
  link: { fontWeight: '900', textDecorationLine: 'underline' },
});

import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useAthleteSession } from '@/lib/athlete-session';
import { usePedSession } from '@/lib/ped-session';
import { MARCH_PAST, marchPastFor } from '@/lib/march-past';
import { AppHeader, Card, Icon, Muted, Screen, colors, styles as ui } from '@/components/ui';

/**
 * March Past order of the colleges (docs/March Past Order.docx), with the signed-in college
 * (athlete or PED) shown on top and highlighted. Opened from More (athletes) and the PED home; needs no login.
 */
export default function MarchPastScreen() {
  const { me } = useAthleteSession();
  const { info } = usePedSession();
  const mine = marchPastFor(info?.college.code || me?.athlete.college?.code);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const list = needle
    ? MARCH_PAST.filter((m) => m.name.toLowerCase().includes(needle) || m.code.toLowerCase().includes(needle) || String(m.no) === needle)
    : MARCH_PAST;

  return (
    <Screen
      edges={['bottom']}
      header={<AppHeader back eyebrow="Dr. ACS AURA 2026" title="March Past Order" subtitle={`${MARCH_PAST.length} colleges · opening ceremony`} />}
    >
      {mine ? (
        <Card style={s.mineCard}>
          <Text style={s.mineEyebrow}>YOUR COLLEGE MARCHES</Text>
          <View style={s.mineRow}>
            <Text style={s.mineNo}>#{mine.no}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.mineName}>{mine.name}</Text>
              <Text style={s.mineAfter}>{mine.no === 1 ? 'First in the march past' : `After ${MARCH_PAST[mine.no - 2].name}`}</Text>
            </View>
          </View>
        </Card>
      ) : null}

      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search college name, code or number"
        placeholderTextColor="#b4b9c4"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search colleges"
        style={ui.field}
      />

      {list.length === 0 ? <Muted style={{ fontSize: 13 }}>No college matches “{q.trim()}”.</Muted> : null}

      <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
        {list.map((m, i) => {
          const isMine = mine?.no === m.no;
          return (
            <View key={m.no} style={[s.row, i > 0 && s.rowBorder, isMine && { backgroundColor: colors.goldSoft }]}>
              <Text style={s.no}>{m.no}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.name, isMine && { fontWeight: '900' }]}>{m.name}</Text>
                <Text style={s.code}>{m.code}</Text>
              </View>
              {isMine ? <Icon name="check" size={18} color={colors.goldDeep} /> : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  mineCard: { backgroundColor: colors.navy, borderWidth: 0, gap: 4 },
  mineEyebrow: { fontSize: 12, fontWeight: '900', color: colors.goldBright, letterSpacing: 1 },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mineNo: { fontSize: 40, fontWeight: '900', color: '#fff' },
  mineName: { fontSize: 15, fontWeight: '800', color: '#fff' },
  mineAfter: { fontSize: 13, fontWeight: '700', color: '#c9d2e6' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  no: { width: 36, textAlign: 'right', fontSize: 15, fontWeight: '900', color: colors.navy },
  name: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  code: { fontSize: 12, fontWeight: '700', color: colors.muted },
});

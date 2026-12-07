import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCachedFetch } from '@/lib/useCachedFetch';
import {
  MQS,
  OOE_CALL_ROOM_NOTE,
  OOE_FIELD_RULES,
  OOE_NOTES,
  ORDER_OF_EVENTS,
  RECORD_EVENTS,
  recordEventName,
  recordHolder,
  type RecordsResponse,
} from '@/lib/order-of-events';
import { AppHeader, Card, Icon, Muted, OfflineBanner, Screen, SectionLabel, Segmented, colors } from '@/components/ui';

/**
 * Order of Events (as printed) + the AIU MQS, VTU record and national record of every event.
 * Opened from More (athletes) and from the PED home; needs no login.
 */
type Tab = 'd1' | 'd2' | 'd3' | 'd4' | 'records';
const TABS: { key: Tab; label: string }[] = [
  { key: 'd1', label: 'Day 1' },
  { key: 'd2', label: 'Day 2' },
  { key: 'd3', label: 'Day 3' },
  { key: 'd4', label: 'Day 4' },
  { key: 'records', label: 'Records' },
];

/** Today's day of the meet (7–10 Dec, India time), else Day 1 */
function todayTab(): Tab {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const i = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].indexOf(ist);
  return (i >= 0 ? `d${i + 1}` : 'd1') as Tab;
}

function RecordBlock({ code, records }: { code: string; records: RecordsResponse['records'] | null }) {
  const r = records?.[code];
  const line = (label: string, mark: string | undefined, holder: string | null) => (
    <View style={s.recRow}>
      <Text style={s.recLabel}>{label}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.recMark}>{mark || '—'}</Text>
        {holder ? <Text style={s.recHolder}>{holder}</Text> : null}
      </View>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      {line('AIU MQS', MQS[code], null)}
      {line('VTU record', r?.vtu?.mark, r?.vtu ? recordHolder(r.vtu) : records ? null : 'Loading…')}
      {line('National', r?.national?.mark, r?.national ? recordHolder(r.national) : null)}
    </View>
  );
}

export default function OrderOfEventsScreen() {
  const [tab, setTab] = useState<Tab>(todayTab);
  const [open, setOpen] = useState<string | null>(null);
  const { data, offline, savedAt, loading, reload } = useCachedFetch<RecordsResponse>('@aura/records', '/records');
  const records = data?.records || null;
  const day = tab === 'records' ? null : ORDER_OF_EVENTS[Number(tab.slice(1)) - 1];

  return (
    <Screen
      edges={['bottom']}
      refreshing={loading}
      onRefresh={reload}
      header={<AppHeader back eyebrow="Dr. ACS AURA 2026" title="Order of Events" subtitle="Schedule · MQS · VTU & National records" />}
    >
      <Segmented value={tab} options={TABS} onChange={(v) => { setTab(v); setOpen(null); }} />

      {day ? (
        <>
          <View style={s.dayHead}>
            <Text style={s.dayTitle}>DAY {day.day}</Text>
            <Text style={s.dayDate}>{day.date}</Text>
          </View>
          <View style={s.note}>
            <Icon name="clock" size={18} color={colors.amber} />
            <Text style={s.noteText}>{OOE_CALL_ROOM_NOTE}</Text>
          </View>
          <Muted style={{ fontSize: 13 }}>Tap an event to see its MQS and records.</Muted>
          {day.rows.map((row, i) => {
            if (row.kind === 'break') {
              return (
                <View key={`b${i}`} style={s.break}>
                  <View style={s.breakLine} />
                  <Text style={s.breakText}>{row.label}</Text>
                  <View style={s.breakLine} />
                </View>
              );
            }
            const key = `${day.day}-${i}`;
            const isOpen = open === key;
            return (
              <Pressable key={key} onPress={() => setOpen(isOpen ? null : key)} accessibilityRole="button" style={({ pressed }) => [s.row, pressed && { opacity: 0.9 }]}>
                <View style={s.rowTop}>
                  <Text style={s.time}>{row.time}</Text>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.event}>
                      {row.event}
                      {row.spec ? <Text style={s.spec}>  · {row.spec}</Text> : null}
                    </Text>
                    <Text style={s.round}>
                      {row.round} · {row.section}
                      <Text style={s.code}>   Code {row.no}</Text>
                    </Text>
                  </View>
                  {row.code ? <Icon name={isOpen ? 'chevronDown' : 'chevron'} size={18} color={colors.muted} /> : null}
                </View>
                {isOpen && row.code ? (
                  <View style={s.rowRecords}>
                    <Text style={s.recEvent}>{recordEventName(row.code)}</Text>
                    <RecordBlock code={row.code} records={records} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {day.medal.length ? (
            <Card style={{ gap: 4, alignItems: 'center' }}>
              <Text style={s.medalTitle}>Medal Ceremony</Text>
              {day.medal.map((m) => (
                <Muted key={m} style={{ fontSize: 13 }}>{m}</Muted>
              ))}
            </Card>
          ) : null}
          <Card style={{ gap: 10 }}>
            <Text style={s.medalTitle}>Field events: bar heights & take-off boards</Text>
            {OOE_FIELD_RULES.map((r) => (
              <View key={r.title} style={{ gap: 2 }}>
                <Text style={s.ruleTitle}>{r.title}</Text>
                {r.lines.map((l) => (
                  <Text key={l} style={s.noteItem}>• {l}</Text>
                ))}
              </View>
            ))}
          </Card>
          {day.day === 4 ? (
            <Card style={{ gap: 8 }}>
              <Text style={s.medalTitle}>Note</Text>
              {OOE_NOTES.map((n, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                  <Text style={s.noteNo}>{i + 1}.</Text>
                  <Text style={s.noteItem}>{n}</Text>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <OfflineBanner offline={offline} lastSyncedAt={savedAt} />
          <Muted style={{ fontSize: 13 }}>
            AIU MQS = Minimum Qualifying Standard 2026-27 for the All India Inter-University meet. VTU and national records as kept by the meet.
          </Muted>
          {(['Men', 'Women', 'Mixed'] as const).map((g) => (
            <View key={g} style={{ gap: 10 }}>
              <SectionLabel>{g.toUpperCase()}</SectionLabel>
              {RECORD_EVENTS.filter((e) => e.group === g).map((e) => (
                <Card key={e.code} style={{ gap: 8 }}>
                  <Text style={s.recEvent}>{e.name}</Text>
                  <RecordBlock code={e.code} records={records} />
                </Card>
              ))}
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  dayHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  dayTitle: { fontSize: 20, fontWeight: '900', color: colors.navy, letterSpacing: 1 },
  dayDate: { fontSize: 14, fontWeight: '700', color: colors.muted },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.amberSoft, borderRadius: 12, padding: 10 },
  noteText: { flex: 1, color: colors.amber, fontWeight: '700', fontSize: 13, lineHeight: 18 },
  break: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  breakLine: { flex: 1, height: 1, backgroundColor: colors.gold },
  breakText: { color: colors.goldDeep, fontWeight: '900', fontSize: 13, textAlign: 'center', flexShrink: 1 },
  row: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: { width: 70, fontSize: 14, fontWeight: '900', color: colors.navy },
  event: { fontSize: 15, fontWeight: '800', color: colors.text },
  spec: { fontSize: 13, fontWeight: '600', color: colors.muted },
  round: { fontSize: 13, fontWeight: '700', color: colors.blue },
  code: { fontSize: 12, fontWeight: '600', color: colors.muted },
  rowRecords: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 8 },
  recEvent: { fontSize: 15, fontWeight: '900', color: colors.navy },
  recRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  recLabel: { width: 86, fontSize: 12, fontWeight: '900', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, paddingTop: 2 },
  recMark: { fontSize: 15, fontWeight: '900', color: colors.text },
  recHolder: { fontSize: 13, fontWeight: '600', color: colors.muted },
  medalTitle: { fontSize: 15, fontWeight: '900', color: colors.navy },
  ruleTitle: { fontSize: 14, fontWeight: '900', color: colors.blue },
  noteNo: { width: 20, fontWeight: '900', color: colors.navy },
  noteItem: { flex: 1, fontSize: 13.5, lineHeight: 19, color: colors.text },
});

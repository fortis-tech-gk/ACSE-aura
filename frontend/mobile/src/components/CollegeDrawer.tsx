import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CollegeDetail, CollegeMedal, StandingRow } from '@/lib/types';
import { api } from '@/lib/api';
import { fmtMark, medal } from '@/lib/format';
import { Icon, Muted, colors } from '@/components/ui';

const pts = (v: number | string) => {
  const n = Number(v) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};

/** The medal list from the API; older API versions only send pointsBreakdown (no marks). */
export function medalsOf(d: CollegeDetail | null): CollegeMedal[] {
  if (!d) return [];
  if (d.items) return d.items;
  return (d.pointsBreakdown || [])
    .map((p) => ({
      eventName: p.events?.name || 'Event',
      eventCode: p.events?.code || '',
      category: p.events?.category || '',
      gender: p.events?.gender || p.squads?.gender || null,
      place: p.place,
      points: Number(p.points) || 0,
      athleteName: p.profiles?.sslc_name || null,
      bibNumber: p.profiles?.bid_number ?? null,
      relay: !p.profiles && p.events?.category === 'relay',
      runners: [],
      mark: null,
      unit: 'seconds' as const,
    }))
    .sort((a, b) => a.place - b.place || a.eventName.localeCompare(b.eventName));
}

/**
 * Bottom drawer with one college's medals, opened by tapping a row on the Standings table.
 * Closes on swipe down (from the handle / header), tapping outside, the close button or Back.
 */
export function CollegeDrawer({ row, onClose }: { row: StandingRow | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<CollegeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const collegeId = row?.college_id ?? null;
  const loading = !!collegeId && loadedFor !== collegeId;

  useEffect(() => {
    if (!collegeId) return;
    let live = true;
    api<CollegeDetail>(`/leaderboard/college/${collegeId}`)
      .then((d) => {
        if (!live) return;
        setDetail(d);
        setError(null);
      })
      .catch((e) => {
        if (!live) return;
        setDetail(null);
        setError(e instanceof Error ? e.message : 'Could not load.');
      })
      .finally(() => live && setLoadedFor(collegeId));
    return () => {
      live = false;
    };
  }, [collegeId]);

  // Swipe down to close
  const [dragY] = useState(() => new Animated.Value(0));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => dragY.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 90 || g.vy > 1) onClose();
          else Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [dragY, onClose]
  );
  useEffect(() => {
    if (row) dragY.setValue(0);
  }, [row, dragY]);

  const shown = loadedFor === collegeId ? detail : null;
  const medals = medalsOf(shown);

  return (
    <Modal visible={!!row} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      {row && (
        <Animated.View style={[s.sheet, { paddingBottom: 18 + insets.bottom, transform: [{ translateY: dragY }] }]}>
          <View {...pan.panHandlers}>
            <View style={s.handle} />
            <View style={s.head}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.code}>
                  {row.college_code} <Text style={s.rank}>· #{row.rank}</Text>
                </Text>
                <Text style={s.name}>{row.college_name}</Text>
                {shown?.college.district ? <Muted style={{ fontSize: 12 }}>{shown.college.district}</Muted> : null}
              </View>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={s.closeBtn}>
                <Icon name="close" size={20} color={colors.navy} />
              </Pressable>
            </View>
            <View style={s.tally}>
              <Tally label="Gold" value={`🥇 ${row.golds}`} />
              <Tally label="Silver" value={`🥈 ${row.silvers}`} />
              <Tally label="Bronze" value={`🥉 ${row.bronzes}`} />
              <Tally label="Points" value={pts(row.total_points)} strong />
            </View>
          </View>

          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 2, paddingBottom: 4 }}>
            {loading && <ActivityIndicator color={colors.navy} style={{ marginVertical: 16 }} />}
            {!loading && error && <Muted style={{ textAlign: 'center', marginVertical: 12 }}>{error}</Muted>}
            {!loading && !error && medals.length === 0 && <Muted style={{ textAlign: 'center', marginVertical: 12 }}>No medals yet.</Muted>}
            {!loading && medals.map((m, i) => <MedalRow key={`${m.eventCode}-${m.place}-${i}`} m={m} />)}
          </ScrollView>
          {!loading && medals.some((m) => ['4X400M-MIX', 'HM-M', 'HM-W'].includes(m.eventCode.toUpperCase())) && (
            <Muted style={{ fontSize: 11, textAlign: 'center' }}>Mixed Relay and Half Marathon medals do not count for the college championships.</Muted>
          )}
        </Animated.View>
      )}
    </Modal>
  );
}

function Tally({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={[s.tallyBox, strong && { backgroundColor: colors.navy }]}>
      <Text style={[s.tallyValue, strong && { color: colors.goldBright }]}>{value}</Text>
      <Text style={[s.tallyLabel, strong && { color: colors.onNavyMuted }]}>{label}</Text>
    </View>
  );
}

function MedalRow({ m }: { m: CollegeMedal }) {
  const who = m.relay ? (m.runners.length ? m.runners.join(', ') : 'Relay team') : m.athleteName || '—';
  return (
    <View style={s.row}>
      <Text style={s.medal}>{medal(m.place) || m.place}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.event} numberOfLines={1}>
          {m.eventName}
        </Text>
        <Text style={s.who} numberOfLines={m.relay ? 2 : 1}>
          {m.relay ? 'Relay · ' : ''}
          {who}
          {!m.relay && m.bibNumber ? ` · Bib ${m.bibNumber}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {m.mark != null && <Text style={s.mark}>{fmtMark(m.mark, m.unit)}</Text>}
        <Text style={s.pts}>+{pts(m.points)} pts</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,18,38,0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '85%',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 10,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  code: { fontSize: 20, fontWeight: '900', color: colors.navy },
  rank: { fontSize: 15, fontWeight: '800', color: colors.goldDeep },
  name: { fontSize: 13, color: colors.text, marginTop: 2 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.navySoft, alignItems: 'center', justifyContent: 'center' },
  tally: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tallyBox: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: colors.goldSoft },
  tallyValue: { fontSize: 16, fontWeight: '900', color: colors.navy },
  tallyLabel: { fontSize: 11, fontWeight: '700', color: colors.muted, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  medal: { width: 28, fontSize: 20, textAlign: 'center' },
  event: { fontSize: 15, fontWeight: '800', color: colors.text },
  who: { fontSize: 12, color: colors.muted },
  mark: { fontSize: 14, fontWeight: '900', color: colors.navy, fontVariant: ['tabular-nums'] },
  pts: { fontSize: 11, fontWeight: '700', color: colors.goldDeep },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ordinal } from '@/lib/format';
import { confirm } from '@/lib/officials/confirm';
import { parseTime } from '@/lib/officials/heats';
import { MORE_ROWS, checkRow, cleanBib, rowCount, type RowStatus, type SheetAthlete } from '@/lib/officials/finishOrder';
import { Button, colors } from '@/components/ui';

/**
 * Long races without heats: positions 1-10 are ready on the sheet. As each runner crosses the line the
 * referee writes the bib, then types the time (read from the timekeeper's watch). The time is saved the
 * same way as in the athlete list below (automatic, works offline). Nothing here starts a clock.
 */
export function FinishOrderSheet({
  heatId,
  athletes,
  timeOf,
  savedOf,
  statusOf,
  lockedNote,
  setTime,
  flush,
  removeResult,
  readOnly,
}: {
  heatId: string;
  athletes: SheetAthlete[];
  /** Time as typed or saved for an athlete ('' when none) */
  timeOf: (id: string) => string;
  savedOf: (id: string) => boolean;
  statusOf: (id: string) => RowStatus;
  /** Why this athlete cannot get a result (did not report), or null */
  lockedNote: (id: string) => string | null;
  setTime: (id: string, time: string) => void;
  flush: (id: string) => void;
  /** Takes a saved athlete out of the results (wrong bib, or a disqualified walker) */
  removeResult: (id: string) => void;
  readOnly: boolean;
}) {
  const storeKey = `@aura/finish-order:${heatId}`;
  const [bibs, setBibs] = useState<string[]>(() => Array(10).fill(''));
  const loaded = useRef(false);

  // The order of bibs lives on the tablet too, so a restart in the middle of the race loses nothing
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(storeKey)
      .then((raw) => {
        if (!alive) return;
        if (raw) {
          const v = JSON.parse(raw);
          if (Array.isArray(v)) setBibs((cur) => [...v.map(String), ...cur.slice(v.length)]);
        }
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
    return () => {
      alive = false;
    };
  }, [storeKey]);
  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(storeKey, JSON.stringify(bibs)).catch(() => {});
  }, [bibs, storeKey]);

  const byBib = useMemo(() => new Map(athletes.map((a) => [a.bib, a])), [athletes]);
  const n = rowCount(bibs);
  const rows = Array.from({ length: n }, (_, i) => bibs[i] ?? '');
  const times = rows.map((b) => {
    const a = byBib.get(b.trim());
    return a ? timeOf(a.id) : '';
  });

  function setBib(i: number, v: string) {
    setBibs((cur) => {
      const next = Array.from({ length: Math.max(cur.length, n) }, (_, k) => cur[k] ?? '');
      next[i] = cleanBib(v);
      return next;
    });
  }

  async function clearRow(i: number) {
    const a = byBib.get(rows[i].trim());
    if (a && savedOf(a.id)) {
      const ok = await confirm(
        'Remove this runner from the results?',
        `${a.name} (bib ${a.bib}) will have no time and no place. Use this for a wrong bib or a disqualified walker.`,
        'Remove'
      );
      if (!ok) return;
      removeResult(a.id);
    }
    setBibs((cur) => {
      const next = Array.from({ length: Math.max(cur.length, n) }, (_, k) => cur[k] ?? '');
      next[i] = '';
      return next;
    });
  }

  return (
    <View style={s.wrap}>
      <Text style={s.title}>FINISH ORDER</Text>
      <Text style={s.help}>
        Position 1 is the first runner across the line. Write the bib, then type the time from the watch (like 31:42.50 or 1:52:34.2). Times save by themselves.
      </Text>
      <View style={s.head}>
        <Text style={[s.th, { width: 46 }]}>POS</Text>
        <Text style={[s.th, { width: 70 }]}>BIB</Text>
        <Text style={[s.th, { flex: 1 }]}>ATHLETE</Text>
        <Text style={[s.th, { width: 116 }]}>TIME</Text>
        <Text style={[s.th, { width: 64 }]}>SAVED</Text>
        <View style={{ width: 34 }} />
      </View>
      {rows.map((bib, i) => {
        const chk = checkRow(i, rows, times, byBib, statusOf);
        const a = chk.athlete;
        const note = a ? lockedNote(a.id) : null;
        const dup = !!chk.warning && chk.warning.includes('already on position');
        const saved = a && !dup ? savedOf(a.id) : false;
        const warn = note || chk.warning;
        const timeBad = !!a && !!times[i] && parseTime(times[i]) == null;
        return (
          <View key={i} style={[s.row, warn ? s.rowWarn : saved ? s.rowOk : null]}>
            <View style={s.line}>
              <Text style={[s.pos, { width: 46 }]}>{ordinal(i + 1)}</Text>
              <TextInput
                value={bib}
                editable={!readOnly && !saved}
                onChangeText={(t) => setBib(i, t)}
                placeholder="bib"
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                maxLength={5}
                style={[s.input, { width: 70 }, saved && s.locked]}
                accessibilityLabel={`Bib for position ${i + 1}`}
              />
              <Text style={[s.who, { flex: 1 }]} numberOfLines={2}>
                {a ? `${a.name} · ${a.unit}` : ''}
              </Text>
              <TextInput
                value={a && !dup ? times[i] : ''}
                editable={!!a && !dup && !readOnly && !note && statusOf(a.id) === 'FINISHED'}
                onChangeText={(t) => a && setTime(a.id, t.replace(/[^0-9.:,]/g, ''))}
                onBlur={() => a && flush(a.id)}
                onSubmitEditing={() => a && flush(a.id)}
                placeholder={a ? 'time' : ''}
                placeholderTextColor="#94a3b8"
                keyboardType="numbers-and-punctuation"
                style={[s.input, { width: 116 }, timeBad && { borderColor: colors.red }]}
                accessibilityLabel={`Time for position ${i + 1}`}
              />
              <Text style={[s.state, { width: 64, color: saved ? colors.green : colors.muted }]}>{saved ? 'Saved ✓' : a && !dup && times[i] ? 'Saving…' : ''}</Text>
              <Pressable
                onPress={() => clearRow(i)}
                disabled={readOnly || !bib}
                style={[s.x, !bib && { opacity: 0.2 }]}
                accessibilityLabel={`Take position ${i + 1} off the sheet`}
              >
                <Text style={s.xText}>×</Text>
              </Pressable>
            </View>
            {!!warn && <Text style={s.warn}>{warn}</Text>}
            {timeBad && !warn && <Text style={s.warn}>Check the time: type it like 31:42.50</Text>}
          </View>
        );
      })}
      {!readOnly && <Button title={`Add ${MORE_ROWS} more positions`} variant="secondary" onPress={() => setBibs((cur) => [...Array.from({ length: n }, (_, k) => cur[k] ?? ''), ...Array(MORE_ROWS).fill('')])} />}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderWidth: 1.5, borderColor: '#374151', borderRadius: 8, padding: 10, gap: 6, backgroundColor: '#fff' },
  title: { textAlign: 'center', fontSize: 15, fontWeight: '900', color: '#111827' },
  help: { fontSize: 12.5, color: colors.muted, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#cbd5e1', paddingBottom: 4 },
  th: { fontSize: 11, fontWeight: '900', color: '#374151', textAlign: 'center' },
  row: { borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingVertical: 4, paddingHorizontal: 4, borderRadius: 4 },
  rowWarn: { backgroundColor: '#fef2f2' },
  rowOk: { backgroundColor: '#f0fdf4' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pos: { fontSize: 15, fontWeight: '900', color: '#111827', textAlign: 'center' },
  input: { minHeight: 40, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, backgroundColor: '#fffbea', textAlign: 'center', fontSize: 18, fontWeight: '800', color: '#0f172a', paddingVertical: 2 },
  locked: { backgroundColor: '#f1f5f9', color: '#475569' },
  who: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  state: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  x: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  xText: { fontSize: 22, fontWeight: '800', color: '#64748b', lineHeight: 24 },
  warn: { color: colors.red, fontSize: 12, fontWeight: '700', marginTop: 2, marginLeft: 52 },
});

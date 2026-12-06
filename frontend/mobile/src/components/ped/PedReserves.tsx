import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/lib/api';
import { confirm, notify } from '@/lib/confirm';
import { usePedSession, type Gender, type PedEntries, type PedEvent } from '@/lib/ped-session';
import { fmtDay, fmtTime } from '@/lib/format';
import { Button, Card, Muted, Pill, SectionLabel, Select, colors } from '@/components/ui';

export function deadlineText(deadline: string | null, open: boolean): string {
  if (!open) return 'Changes closed';
  if (!deadline) return 'Open — deadline set when the schedule is published';
  return `Change until ${fmtTime(deadline)}, ${fmtDay(deadline)}`;
}

// The 'Athlete going out' choice meaning nobody goes out: the reserve is added (college has < 2)
const ADD = '__add__';

const who = (a: { name: string; bib: number | null }) => (a.bib != null ? `${a.name} (#${a.bib})` : a.name);

function SwapSheet({ event, onClose, onDone }: { event: PedEvent; onClose: () => void; onDone: () => void }) {
  const { call } = usePedSession();
  // VTU allows 2 per college per event: below 2 the reserve is added, nobody has to go out
  const canAdd = event.entries.length < 2;
  // A reserve who already has 2 individual events gives one up; with only one of them still open it is preselected
  const defaultGiveUp = (id: string | null) => {
    const regs = event.reserves.find((a) => a.id === id)?.regulars || [];
    const open = regs.filter((r) => r.open);
    return regs.length >= 2 && open.length === 1 ? open[0].id : null;
  };
  const firstIn = event.reserves.length === 1 ? event.reserves[0].id : null;
  const [outId, setOutId] = useState<string | null>(canAdd ? ADD : null);
  const [inId, setInId] = useState<string | null>(firstIn);
  const [giveUp, setGiveUp] = useState<string | null>(defaultGiveUp(firstIn));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdd = canAdd && outId === ADD;
  const out = event.entries.find((a) => a.id === outId) || null;
  const res = event.reserves.find((a) => a.id === inId) || null;
  const needsGiveUp = !!res && res.regulars.length >= 2;
  const giveUpEvent = res?.regulars.find((r) => r.id === giveUp) || null;
  const ready = (isAdd || !!out) && !!res && (!needsGiveUp || !!giveUpEvent);
  const stays = event.entries.map((a) => a.name).join(', ');

  async function save() {
    if ((!isAdd && !out) || !res) return;
    const lines = [
      isAdd ? `${res.name} is added to ${event.name}.` : `${res.name} runs ${event.name} in place of ${out!.name}.`,
      isAdd ? (stays ? `${stays} stays in ${event.name}.` : '') : `${out!.name} is removed from ${event.name}.`,
      !res.accredited ? `${res.name} is not accredited yet — they must be accredited before the event.` : '',
      needsGiveUp && giveUpEvent ? `${res.name} gives up ${giveUpEvent.name}.` : '',
      'This cannot be undone from the app.',
    ].filter(Boolean);
    if (!(await confirm(isAdd ? 'Add the reserve?' : 'Swap the reserve in?', lines.join('\n'), isAdd ? 'Add' : 'Swap'))) return;
    setSaving(true);
    setError(null);
    try {
      const r = await call<{ result: { lane: number | null; droppedReserve: string | null } }>('/ped/reserve-swap', {
        method: 'POST',
        body: { eventId: event.id, outProfileId: isAdd ? null : out!.id, reserveProfileId: res.id, giveUpEventId: needsGiveUp ? giveUp : null },
      });
      const extra = [
        r.result.lane ? `${res.name} takes lane / order ${r.result.lane}.` : '',
        r.result.droppedReserve && out ? `${out.name} has no individual event left, so their reserve entry for ${r.result.droppedReserve} was removed (Rule 36).` : '',
      ].filter(Boolean);
      notify(isAdd ? 'Reserve added' : 'Reserve swapped in', [`${res.name} is now entered in ${event.name}.`, ...extra].join('\n'));
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={s.sheet} onPress={() => {}}>
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            <Text style={s.sheetTitle}>{isAdd ? 'Add reserve' : 'Swap reserve'} · {event.name}</Text>
            <Select
              label="Athlete going out"
              value={outId}
              options={[
                ...(canAdd ? [{ value: ADD, label: event.entries.length ? 'Nobody — add as 2nd entry' : 'Nobody — add as an entry', sub: stays ? `${stays} stays in` : undefined }] : []),
                ...event.entries.map((a) => ({ value: a.id, label: who(a) })),
              ]}
              onChange={setOutId}
            />
            <Select
              label="Reserve coming in"
              value={inId}
              options={event.reserves.map((a) => ({
                value: a.id,
                label: who(a),
                sub: a.regulars.length ? `Own events: ${a.regulars.map((r) => r.name).join(', ')}` : 'No other individual event',
              }))}
              onChange={(v) => {
                setInId(v);
                setGiveUp(defaultGiveUp(v));
              }}
            />
            {res && !res.accredited ? (
              <Text style={s.warn}>
                {res.name} is not accredited yet. The call room roll call lists accredited athletes only — get {res.name} accredited before the event, or they cannot compete.
              </Text>
            ) : null}
            {needsGiveUp && res ? (
              <View style={{ gap: 6 }}>
                <Muted>{res.name} already has 2 individual events. An athlete can run at most 2, so pick one to give up.</Muted>
                <Select
                  label="Event to give up"
                  value={giveUp}
                  options={res.regulars.filter((r) => r.open).map((r) => ({ value: r.id, label: r.name }))}
                  onChange={setGiveUp}
                />
                {res.regulars.every((r) => !r.open) ? <Muted style={{ color: colors.red }}>Both of their events are already closed for changes.</Muted> : null}
              </View>
            ) : null}
            {error ? <Text style={s.error}>{error}</Text> : null}
            {needsGiveUp && res && !giveUpEvent ? <Muted style={{ color: colors.amber }}>Choose the event to give up, then tap {isAdd ? 'Add reserve' : 'Swap in'}.</Muted> : null}
            <Button title={isAdd ? 'Add reserve' : 'Swap in'} variant="gold" onPress={save} loading={saving} disabled={!ready} />
            <Button title="Cancel" variant="ghost" onPress={onClose} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function PedReserves({ data, gender, onChanged }: { data: PedEntries | null; gender: Gender; onChanged: () => void }) {
  const [swapping, setSwapping] = useState<PedEvent | null>(null);
  if (!data?.events) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  const withReserves = data.events.filter((e) => e.reserves.length > 0);
  const others = data.events.filter((e) => e.reserves.length === 0 && e.entries.length > 0);

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 6 }}>
        <Text style={s.title}>Bring a reserve into an event</Text>
        <Muted>
          Until 10 PM the day before the event. Your college can have 2 athletes in an event: if it has fewer, the reserve is added and nobody goes out; if it has 2, the reserve takes one athlete&apos;s place (and lane, if heats are drawn). A reserve who already has 2 individual events must give one up.
        </Muted>
      </Card>

      <SectionLabel>{gender === 'men' ? "MEN'S" : "WOMEN'S"} EVENTS WITH A RESERVE</SectionLabel>
      {withReserves.length === 0 ? <Muted>No reserves nominated in this squad.</Muted> : null}
      {withReserves.map((e) => (
        <Card key={e.id} style={s.card}>
          <View style={s.head}>
            <Text style={[s.title, { flex: 1 }]}>{e.name}</Text>
            <Pill label={e.open ? 'Open' : 'Closed'} tone={e.open ? 'green' : 'grey'} />
          </View>
          <Muted style={{ fontSize: 13 }}>{deadlineText(e.deadline, e.open)}</Muted>
          <Text style={s.label}>Entered</Text>
          {e.entries.length ? e.entries.map((a) => <Text key={a.id} style={s.name}>{who(a)}</Text>) : <Muted>None</Muted>}
          <Text style={s.label}>Reserve</Text>
          {e.reserves.map((a) => (
            <Text key={a.id} style={s.name}>
              {who(a)}
              <Text style={s.small}>
                {a.regulars.length >= 2 ? '  · has 2 events' : ''}
                {!a.accredited ? '  · not accredited' : ''}
              </Text>
            </Text>
          ))}
          {e.open ? <Button title={e.entries.length < 2 ? 'Bring reserve in' : 'Swap reserve in'} icon="refresh" variant="secondary" onPress={() => setSwapping(e)} /> : null}
        </Card>
      ))}

      {others.length ? (
        <>
          <SectionLabel>OTHER EVENTS</SectionLabel>
          <Card style={{ gap: 4 }}>
            {others.map((e) => (
              <Text key={e.id} style={s.name}>
                {e.name}
                <Text style={s.small}>  · {e.entries.map((a) => a.name).join(', ')}</Text>
              </Text>
            ))}
          </Card>
        </>
      ) : null}

      {swapping ? (
        <SwapSheet
          event={swapping}
          onClose={() => setSwapping(null)}
          onDone={() => {
            setSwapping(null);
            onChanged();
          }}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontWeight: '900', color: colors.navy },
  label: { fontSize: 11, fontWeight: '900', color: colors.muted, letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  small: { fontSize: 13, fontWeight: '600', color: colors.muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,30,61,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 32, maxHeight: '90%', width: '100%', maxWidth: 720, alignSelf: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: colors.navy },
  error: { color: colors.red, fontWeight: '700' },
  warn: { color: colors.amber, fontWeight: '700', backgroundColor: colors.amberSoft, padding: 10, borderRadius: 10, lineHeight: 20 },
});

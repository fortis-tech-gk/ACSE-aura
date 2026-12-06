'use client';
import React, { useState } from 'react';
import { ApiError } from '@/lib/athlete-app/api';
import { confirmDialog, notify } from '@/lib/athlete-app/misc';
import { usePedSession, type Gender, type PedEntries, type PedEvent } from '@/lib/athlete-app/ped-session';
import { fmtDay, fmtTime } from '@/lib/athlete-app/format';
import { Button, Card, Muted, Pill, SectionLabel, Select, Sheet, colors } from '../ui';

export function deadlineText(deadline: string | null, open: boolean): string {
  if (!open) return 'Changes closed';
  if (!deadline) return 'Open — deadline set when the schedule is published';
  return `Change until ${fmtTime(deadline)}, ${fmtDay(deadline)}`;
}

// The 'Athlete going out' choice meaning nobody goes out: the reserve is added (college has < 2)
const ADD = '__add__';

export const who = (a: { name: string; bib: number | null }) => (a.bib != null ? `${a.name} (#${a.bib})` : a.name);

export const pedStyles = {
  title: { fontSize: 16, fontWeight: 900, color: colors.navy } as React.CSSProperties,
  label: { fontSize: 11, fontWeight: 900, color: colors.muted, letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 } as React.CSSProperties,
  name: { fontSize: 15, fontWeight: 700 } as React.CSSProperties,
  small: { fontSize: 13, fontWeight: 600, color: colors.muted } as React.CSSProperties,
  sheetTitle: { fontSize: 18, fontWeight: 900, color: colors.navy } as React.CSSProperties,
  error: { color: colors.red, fontWeight: 700 } as React.CSSProperties,
};
const s = pedStyles;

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
    if (!confirmDialog(isAdd ? 'Add the reserve?' : 'Swap the reserve in?', lines.join('\n'))) return;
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
    <Sheet onClose={onClose} cream>
      <div style={s.sheetTitle}>{isAdd ? 'Add reserve' : 'Swap reserve'} · {event.name}</div>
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
        <div style={{ color: colors.amber, fontWeight: 700, background: colors.amberSoft, padding: 10, borderRadius: 10, lineHeight: '20px' }}>
          {res.name} is not accredited yet. The call room roll call lists accredited athletes only — get {res.name} accredited before the event, or they cannot compete.
        </div>
      ) : null}
      {needsGiveUp && res ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Muted>{res.name} already has 2 individual events. An athlete can run at most 2, so pick one to give up.</Muted>
          <Select label="Event to give up" value={giveUp} options={res.regulars.filter((r) => r.open).map((r) => ({ value: r.id, label: r.name }))} onChange={setGiveUp} />
          {res.regulars.every((r) => !r.open) ? <Muted style={{ color: colors.red }}>Both of their events are already closed for changes.</Muted> : null}
        </div>
      ) : null}
      {error ? <div style={s.error}>{error}</div> : null}
      {needsGiveUp && res && !giveUpEvent ? <Muted style={{ color: colors.amber }}>Choose the event to give up, then tap {isAdd ? 'Add reserve' : 'Swap in'}.</Muted> : null}
      <Button title={isAdd ? 'Add reserve' : 'Swap in'} variant="gold" onPress={save} loading={saving} disabled={!ready} />
      <Button title="Cancel" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

export function PedReserves({ data, gender, onChanged }: { data: PedEntries | null; gender: Gender; onChanged: () => void }) {
  const [swapping, setSwapping] = useState<PedEvent | null>(null);
  if (!data?.events) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;
  const withReserves = data.events.filter((e) => e.reserves.length > 0);
  const others = data.events.filter((e) => e.reserves.length === 0 && e.entries.length > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Card gap={6}>
        <div style={s.title}>Bring a reserve into an event</div>
        <Muted>
          Until 10 PM the day before the event. Your college can have 2 athletes in an event: if it has fewer, the reserve is added and nobody goes out; if it has 2, the reserve takes one athlete&apos;s place (and lane, if heats are drawn). A reserve who already has 2 individual events must give one up.
        </Muted>
      </Card>

      <SectionLabel>{gender === 'men' ? "MEN'S" : "WOMEN'S"} EVENTS WITH A RESERVE</SectionLabel>
      {withReserves.length === 0 ? <Muted>No reserves nominated in this squad.</Muted> : null}
      {withReserves.map((e) => (
        <Card key={e.id} gap={6}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ ...s.title, flex: 1 }}>{e.name}</div>
            <Pill label={e.open ? 'Open' : 'Closed'} tone={e.open ? 'green' : 'grey'} />
          </div>
          <Muted style={{ fontSize: 13 }}>{deadlineText(e.deadline, e.open)}</Muted>
          <div style={s.label}>Entered</div>
          {e.entries.length ? (
            e.entries.map((a) => (
              <div key={a.id} style={s.name}>
                {who(a)}
              </div>
            ))
          ) : (
            <Muted>None</Muted>
          )}
          <div style={s.label}>Reserve</div>
          {e.reserves.map((a) => (
            <div key={a.id} style={s.name}>
              {who(a)}
              <span style={s.small}>
                {a.regulars.length >= 2 ? '  · has 2 events' : ''}
                {!a.accredited ? '  · not accredited' : ''}
              </span>
            </div>
          ))}
          {e.open ? <Button title={e.entries.length < 2 ? 'Bring reserve in' : 'Swap reserve in'} icon="refresh" variant="secondary" onPress={() => setSwapping(e)} /> : null}
        </Card>
      ))}

      {others.length ? (
        <>
          <SectionLabel>OTHER EVENTS</SectionLabel>
          <Card gap={4}>
            {others.map((e) => (
              <div key={e.id} style={s.name}>
                {e.name}
                <span style={s.small}> · {e.entries.map((a) => a.name).join(', ')}</span>
              </div>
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
    </div>
  );
}

'use client';
import React, { useState } from 'react';
import { ApiError } from '@/lib/athlete-app/api';
import { notify } from '@/lib/athlete-app/misc';
import { usePedSession, type Gender, type PedEntries, type PedRelay, type PedRelayMember } from '@/lib/athlete-app/ped-session';
import { Button, Card, Icon, Muted, Pill, SectionLabel, Sheet, colors } from '../ui';
import { deadlineText, pedStyles as s, who } from './PedReserves';

/** Mixed 4x400m: legs 1 & 3 women, legs 2 & 4 men */
const mixedLegGender = (leg: number): Gender => (leg === 1 || leg === 3 ? 'women' : 'men');

function RunnersSheet({ team, onClose, onDone }: { team: PedRelay; onClose: () => void; onDone: () => void }) {
  const { call } = usePedSession();
  // legs[0..3] = profile id on leg 1..4; start from the current line-up (a withdrawn runner's leg
  // starts empty — they cannot run and are not in the list to tap off)
  const [legs, setLegs] = useState<(string | null)[]>(() => [1, 2, 3, 4].map((l) => team.members.find((m) => !m.isReserve && !m.withdrawn && m.leg === l)?.id ?? null));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eligible = team.members.filter((m) => !m.withdrawn);

  function tap(m: PedRelayMember) {
    setError(null);
    const at = legs.indexOf(m.id);
    if (at >= 0) {
      setLegs(legs.map((x, i) => (i === at ? null : x)));
      return;
    }
    const free = legs.findIndex((x, i) => x === null && (!team.isMixed || mixedLegGender(i + 1) === m.gender));
    if (free < 0) {
      setError(team.isMixed ? `No free ${m.gender === 'women' ? 'women' : 'men'}'s leg. Tap a runner to take them off first.` : 'All 4 legs are taken. Tap a runner to take them off first.');
      return;
    }
    setLegs(legs.map((x, i) => (i === free ? m.id : x)));
  }

  async function save() {
    if (legs.some((x) => !x)) return setError('Choose a runner for every leg.');
    setSaving(true);
    setError(null);
    try {
      await call('/ped/relay-runners', { method: 'POST', body: { relayTeamId: team.teamId, runnerIds: legs } });
      notify('Relay runners saved', `${team.eventName}: the 4 runners are set. The others stay as reserves; the call room can still swap a reserve in on the day.`);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const byId = new Map(team.members.map((m) => [m.id, m]));
  return (
    <Sheet onClose={onClose} cream>
      <div style={s.sheetTitle}>Running 4 · {team.eventName}</div>
      <Muted>
        Tap athletes in running order: the first tap runs leg 1, the next leg 2, and so on. Tap again to take them off.
        {team.isMixed ? ' Mixed relay: legs 1 & 3 women, legs 2 & 4 men.' : ''}
      </Muted>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {legs.map((id, i) => {
          const m = id ? byId.get(id) : null;
          return (
            <div key={i} style={{ borderRadius: 12, border: `1.5px solid ${m ? colors.gold : colors.border}`, padding: 10, background: '#fff', minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 900, color: colors.muted, letterSpacing: 1, textTransform: 'uppercase' }}>
                Leg {i + 1}
                {team.isMixed ? ` · ${mixedLegGender(i + 1) === 'women' ? 'W' : 'M'}` : ''}
              </div>
              <div className="aa-ellipsis" style={{ fontSize: 15, fontWeight: 800, color: colors.navy }}>
                {m ? m.name : '—'}
              </div>
            </div>
          );
        })}
      </div>

      {eligible.map((m) => {
        const leg = legs.indexOf(m.id);
        const onLeg = leg >= 0;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => tap(m)}
            role="checkbox"
            aria-checked={onLeg}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 12,
              borderRadius: 14,
              background: onLeg ? colors.goldSoft : '#fff',
              border: `1.5px solid ${onLeg ? colors.gold : colors.border}`,
              textAlign: 'left',
              width: '100%',
            }}
          >
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                border: `1.5px solid ${onLeg ? colors.navy : colors.border}`,
                background: onLeg ? colors.navy : 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                color: onLeg ? colors.goldBright : colors.navy,
                flexShrink: 0,
              }}
            >
              {onLeg ? leg + 1 : ''}
            </span>
            <div style={{ flex: 1 }}>
              <div style={s.name}>{who(m)}</div>
              {team.isMixed && m.gender ? <Muted style={{ fontSize: 12 }}>{m.gender === 'women' ? 'Woman' : 'Man'}</Muted> : null}
            </div>
            {onLeg ? <Icon name="check" size={20} color={colors.gold} /> : null}
          </button>
        );
      })}

      {error ? <div style={s.error}>{error}</div> : null}
      <Button title="Save running 4" variant="gold" onPress={save} loading={saving} disabled={legs.some((x) => !x)} />
      <Button title="Cancel" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

export function PedRelays({ data, onChanged }: { data: PedEntries | null; gender: Gender; onChanged: () => void }) {
  const [editing, setEditing] = useState<PedRelay | null>(null);
  if (!data?.relays) return <Muted style={{ textAlign: 'center', marginTop: 24 }}>Loading…</Muted>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Card gap={6}>
        <div style={s.title}>Choose the running 4</div>
        <Muted>Until 1 hour before the relay's call room time. Pick the 4 runners and their legs; the rest stay as reserves.</Muted>
      </Card>

      <SectionLabel>RELAY TEAMS</SectionLabel>
      {data.relays.length === 0 ? <Muted>No relay nominations in this squad.</Muted> : null}
      {data.relays.map((t) => {
        const runners = t.members.filter((m) => !m.isReserve).sort((a, b) => (a.leg ?? 9) - (b.leg ?? 9));
        const reserves = t.members.filter((m) => m.isReserve);
        return (
          <Card key={t.teamId} gap={6}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ ...s.title, flex: 1 }}>{t.eventName}</div>
              <Pill label={t.open ? 'Open' : 'Closed'} tone={t.open ? 'green' : 'grey'} />
            </div>
            <Muted style={{ fontSize: 13 }}>{deadlineText(t.deadline, t.open)}</Muted>
            <div style={s.label}>Running</div>
            {runners.length ? (
              runners.map((m) => (
                <div key={m.id} style={s.name}>
                  <span style={s.small}>Leg {m.leg} · </span>
                  {who(m)}
                </div>
              ))
            ) : (
              <Muted>Not chosen yet</Muted>
            )}
            {reserves.length ? (
              <>
                <div style={s.label}>Reserves</div>
                {reserves.map((m) => (
                  <div key={m.id} style={s.name}>
                    {who(m)}
                    {m.withdrawn ? <span style={s.small}> · withdrawn</span> : null}
                  </div>
                ))}
              </>
            ) : null}
            {t.members.length < 4 ? <Muted style={{ color: colors.amber }}>Only {t.members.length} nominated — a team needs 4.</Muted> : null}
            {t.open && t.members.length >= 4 ? <Button title="Choose running 4" icon="relay" variant="secondary" onPress={() => setEditing(t)} /> : null}
          </Card>
        );
      })}

      {editing ? (
        <RunnersSheet
          team={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

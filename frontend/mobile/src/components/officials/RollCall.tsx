import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useOfficialSession, type Outcome } from '@/lib/officials/session';
import { useHeat } from '@/lib/officials/useHeat';
import { useOfficialsLayout } from '@/lib/officials/layout';
import { athleteIdFromQr } from '@/lib/officials/scan-logic';
import { confirm, notify } from '@/lib/officials/confirm';
import type { AthleteRef, OpPayload } from '@/lib/officials/types';
import { ScanPanel } from './ScanPanel';
import { Button, Card, Muted, OfflineBanner, Pill, colors, shadow } from '@/components/ui';

type Status = 'PENDING' | 'REPORTED' | 'SCRATCH' | 'DNS';
type Entry = {
  id: string;
  status: Status;
  notes: string;
  substituted_for: string | null;
  profiles: { id: string; sslc_name: string; bid_number: number | null; squads: { colleges: { code: string; name: string } | null } | null } | null;
  relay_teams: {
    id: string;
    squads: { colleges: { code: string; name: string } | null } | null;
    relay_members: { id: string; leg_order: number | null; is_reserve: boolean; profiles: { id: string; sslc_name: string; bid_number: number | null } | null }[];
  } | null;
};
type Data = {
  event: { id: string; name: string; code: string; category: string; max_lanes: number | null };
  stage: string;
  /** Photo finish MANUAL mode for this event: attendance only, the vendor makes the heats */
  manualHeats?: boolean;
  /** Heats loaded from the photo finish start list (6-12-2026); closed by hand with "Close roll call" */
  premade?: boolean;
  startAt?: string | null;
  /** Start-list heat and lane (field: order) of each entry */
  places?: Record<string, { heat: number; lane: number }>;
  rollCall: { id: string; status: 'OPEN' | 'DRAWN'; num_heats: number | null } | null;
  entries: Entry[];
  reserves: Record<string, { id: string; name: string; bib: number | null }[]>;
};

const UI: Record<Status, { label: string; tone: 'green' | 'grey' | 'red' | 'amber' }> = {
  REPORTED: { label: 'Present', tone: 'green' },
  PENDING: { label: 'Not yet', tone: 'grey' },
  SCRATCH: { label: 'Scratched', tone: 'amber' },
  DNS: { label: 'DNS', tone: 'red' },
};

/**
 * Event roll call: every entrant of the event's first round reports here. The heats come from the
 * photo finish start list (the call room no longer prepares them, 6-12-2026). The official taps
 * "Close roll call" (7-12-2026, nothing closes on its own): everyone not scanned in is DNS and the
 * heats go to the referee. Combined events still have their group prepared here.
 */
export function RollCall({ eventId, stage }: { eventId: string; stage: string }) {
  const { submitOp, rosterIndex } = useOfficialSession();
  const { wide, cameraHeight, large } = useOfficialsLayout();
  const tag = `rc:${eventId}:${stage}`;
  const path = `/callroom/rollcalls/${eventId}?stage=${stage}`;
  const { data, offline, savedAt, error, reload, pending } = useHeat<Data>(tag, path, 10000);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const entries = useMemo(() => data?.entries || [], [data]);
  const rc = data?.rollCall || null;
  const isOpen = rc?.status === 'OPEN';
  const drawn = rc?.status === 'DRAWN';
  const field = !!data?.event.category.startsWith('field');
  const combined = data?.event.category === 'combined';
  const premade = !!data?.premade;
  const startTime = data?.startAt ? new Date(data.startAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }) : null;

  /** Server status, then what is saved on the device but not sent yet */
  const statusOf = useMemo(() => {
    const m = new Map<string, Status>();
    for (const e of entries) m.set(e.id, e.status);
    for (const op of pending) {
      if (op.path === '/callroom/rollcalls/mark') m.set(op.body.entryId as string, op.body.status as Status);
      else if (op.path === '/callroom/rollcalls/scan') {
        const e = findEntry(entries, op.body as any, rosterIndex.byBib);
        if (e && m.get(e.id) !== 'SCRATCH') m.set(e.id, 'REPORTED');
      }
    }
    return m;
  }, [entries, pending, rosterIndex]);

  const counts = useMemo(() => {
    let present = 0, missing = 0, out = 0;
    for (const e of entries) {
      const st = statusOf.get(e.id);
      if (st === 'REPORTED') present++;
      else if (st === 'PENDING') missing++;
      else out++;
    }
    return { present, missing, out };
  }, [entries, statusOf]);

  const run = useCallback(
    // Call room needs the network at all times: nothing is saved on the tablet to send later
    async (op: OpPayload, queueable = false) => {
      const r = await submitOp({ ...op, heatId: tag }, { queueable });
      if (r.status === 'ok') reload();
      if (r.status === 'rejected' || r.status === 'offline') notify('Not done', r.message);
      return r;
    },
    [submitOp, reload, tag]
  );

  const onScan = useCallback(
    async (ref: AthleteRef): Promise<Outcome> => {
      if (!isOpen) {
        return drawn
          ? { tone: 'red', title: 'Call room closed', detail: 'Athletes who did not report are DNS.', athlete: null, offline: false }
          : { tone: 'red', title: 'Open the roll call first', detail: 'Tap "Open roll call" above.', athlete: null, offline: false };
      }
      if ('qrToken' in ref && !athleteIdFromQr(ref.qrToken)) return { tone: 'red', title: 'Not an AURA ID card', athlete: null, offline: false };
      const known = 'qrToken' in ref ? rosterIndex.byId.get(athleteIdFromQr(ref.qrToken) || '') : rosterIndex.byBib.get(Number(ref.bib));
      const fallback = known ? { name: known.name, bib: known.bib, college: known.collegeCode, photoUrl: known.photoUrl } : null;
      const r = await submitOp({ path: '/callroom/rollcalls/scan', body: { eventId, stage, ...ref, actedAt: new Date().toISOString() }, label: 'Roll call check-in', heatId: tag }, { queueable: false });
      if (r.status === 'ok') {
        reload();
        return { tone: r.data.alreadyReported ? 'amber' : 'green', title: r.data.alreadyReported ? 'Already present' : 'Present', detail: r.data.relayRole || '', athlete: r.data.athlete, offline: false };
      }
      if (r.status === 'rejected') return { tone: 'red', title: 'Not allowed', detail: r.message, athlete: r.data?.athlete || fallback, offline: false };
      return { tone: 'red', title: 'No network — not recorded', detail: ('message' in r && r.message) || 'The call room needs the internet. Check the Wi-Fi / mobile data and scan again.', athlete: fallback, offline: false };
    },
    [isOpen, drawn, rosterIndex, submitOp, eventId, stage, tag, reload]
  );

  async function openRollCall() {
    setBusy(true);
    await run({ path: '/callroom/rollcalls/open', body: { eventId, stage }, label: 'Roll call opened' }, false);
    setBusy(false);
  }

  /** Combined events only: one group of everyone present */
  async function prepareGroup() {
    const msg = [
      `${counts.present} present → one group.`,
      counts.missing ? `${counts.missing} not reported will be DNS (did not start).` : 'Everyone on the list has reported.',
      'The group goes straight to the referee and cannot be redrawn here.',
    ].join(' ');
    if (!(await confirm('Send the group to the referee?', msg, 'Send to referee'))) return;
    setBusy(true);
    const r = await run({ path: '/callroom/rollcalls/prepare', body: { eventId, stage }, label: 'Group prepared' }, false);
    setBusy(false);
    if (r.status === 'ok') {
      const res = r.data?.result || {};
      notify('Sent to the referee', `${res.reported ?? counts.present} athletes · ${res.dns ?? 0} DNS.`);
    }
  }

  /** Start-list events (7-12-2026): the official ends the roll call by hand; nothing closes on its own */
  async function closeRollCall() {
    const nobody = counts.present === 0;
    const msg = nobody
      ? 'Nobody is marked present. Closing now makes EVERY athlete in this event DNS.'
      : [
          `${counts.present} present keep their heat and lane from the start list.`,
          counts.missing ? `${counts.missing} not scanned in will be DNS (did not start).` : 'Everyone on the list has reported.',
          'The heats go to the referee. This cannot be undone here.',
        ].join(' ');
    if (!(await confirm(nobody ? 'Close with nobody present?' : 'Close the roll call?', msg, 'Close roll call'))) return;
    setBusy(true);
    const r = await run({ path: '/callroom/rollcalls/prepare', body: { eventId, stage, force: nobody }, label: 'Roll call closed' }, false);
    setBusy(false);
    if (r.status === 'ok') {
      const res = r.data?.result || {};
      notify('Roll call closed', `${res.reported ?? counts.present} present · ${res.dns ?? 0} DNS. The heats are with the referee.`);
    }
  }

  function mark(e: Entry, status: Status) {
    setOpen(null);
    run({ path: '/callroom/rollcalls/mark', body: { entryId: e.id, status }, label: `${entryName(e)}: ${UI[status].label}` });
  }

  async function bringReserve(e: Entry, reserve: { id: string; name: string; bib: number | null }) {
    if (!(await confirm('Use the reserve?', `${reserve.name} comes in for ${entryName(e)}, who will not compete in this event.`, 'Use reserve'))) return;
    setOpen(null);
    const r = await run({ path: '/callroom/rollcalls/reserve-swap', body: { entryId: e.id, reserveProfileId: reserve.id }, label: `Reserve ${reserve.name} in` }, false);
    if (r.status === 'ok') notify('Reserve in', `${reserve.name} is on the roll call and marked present.`);
  }

  if (!data) {
    return (
      <Card>
        <Muted>{error || 'Loading the roll call…'}</Muted>
      </Card>
    );
  }

  const scanner = <ScanPanel onScan={onScan} hint="Scan ID card — roll call" cameraHeight={wide ? cameraHeight : Math.min(cameraHeight, 320)} large={large} />;

  const list = (
    <View style={{ gap: 10 }}>
      <View style={s.counts}>
        <Count label="Present" n={counts.present} tone={colors.green} />
        <Count label="Not yet" n={counts.missing} tone={colors.muted} />
        <Count label="Out" n={counts.out} tone={colors.red} />
      </View>
      {entries.map((e) => {
        const st = statusOf.get(e.id) || 'PENDING';
        const ui = UI[st];
        const res = data.reserves?.[e.id] || [];
        return (
          <Card key={e.id} style={{ gap: 8, padding: 12 }}>
            <Pressable
              onPress={() => isOpen && setOpen(open === e.id ? null : e.id)}
              style={s.entry}
              accessibilityRole="button"
              accessibilityLabel={`${entryName(e)}, ${ui.label}${isOpen ? '. Tap to change.' : ''}`}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={1}>{entryName(e)}</Text>
                <Muted style={{ fontSize: 13 }}>{[placeLabel(data.places?.[e.id], field), entrySub(e), e.notes].filter(Boolean).join(' · ')}</Muted>
              </View>
              <Pill label={ui.label} tone={ui.tone} />
            </Pressable>
            {open === e.id && isOpen && (
              <View style={{ gap: 8 }}>
                <View style={s.actions}>
                  <Chip label="Present" onPress={() => mark(e, 'REPORTED')} />
                  <Chip label="Not yet" onPress={() => mark(e, 'PENDING')} />
                  <Chip label="Scratch" onPress={() => mark(e, 'SCRATCH')} />
                </View>
                {e.profiles && st !== 'REPORTED' && res.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Muted style={{ fontSize: 13 }}>Not here? A reserve from the same college can come in:</Muted>
                    <View style={s.actions}>
                      {res.map((r) => (
                        <Chip key={r.id} label={`Use reserve: ${r.name}${r.bib != null ? ` (${r.bib})` : ''}`} onPress={() => bringReserve(e, r)} />
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}
          </Card>
        );
      })}
      {rc && entries.length === 0 && (
        <Card>
          <Muted>No eligible entrants (accredited, college fees verified) for this event.</Muted>
        </Card>
      )}
    </View>
  );

  return (
    <View style={{ gap: 14 }}>
      <OfflineBanner offline={offline} lastSyncedAt={savedAt} note="Roll call needs the internet. Nothing is recorded while it is offline — scan again when the network is back." />
      <View style={s.head}>
        <Text style={s.title}>{data.event.name}</Text>
        <Muted>{`${data.stage === 'FINAL' ? 'Final' : 'First round'} · roll call`}</Muted>
      </View>

      {!rc && (
        <>
          <Button title="Open roll call" icon="door" variant="gold" onPress={openRollCall} loading={busy} />
          <Muted style={{ fontSize: 13 }}>
            Every athlete entered in this event comes to the call room and scans in. The heats come from the photo finish start list.
            {' At the end the call room taps Close roll call: everyone not scanned in becomes DNS.'}
          </Muted>
        </>
      )}
      {isOpen && (
        <View style={s.buttons}>
          {combined ? (
            <Button title={`Send group to referee (${counts.present} present)`} variant="primary" onPress={prepareGroup} loading={busy} disabled={counts.present === 0} style={{ flexGrow: 1 }} />
          ) : premade ? (
            <>
              <Button title={`Close roll call (${counts.present} present)`} icon="door" variant="primary" onPress={closeRollCall} loading={busy} style={{ flexGrow: 1 }} />
              <Muted style={{ fontSize: 13, flexBasis: '100%' }}>
                {`Heats from the photo finish start list. Scan everyone in${startTime ? ` (start ${startTime})` : ''}, then tap Close roll call: everyone not scanned in becomes DNS and the heats go to the referee. It does not close on its own.`}
              </Muted>
            </>
          ) : (
            <Muted style={{ fontSize: 13, flexBasis: '100%' }}>
              {`The photo finish start list for this event is not loaded yet. Keep scanning (${counts.present} present) and tell the meet office.`}
            </Muted>
          )}
          <Button title="Refresh list" variant="secondary" onPress={openRollCall} loading={busy} />
        </View>
      )}
      {drawn && (
        <Card style={{ backgroundColor: colors.greenSoft, borderColor: colors.greenSoft, gap: 8 }}>
          <Text style={{ color: colors.green, fontWeight: '800' }}>
            Call room closed{rc?.num_heats ? ` · ${rc.num_heats} heat${rc.num_heats === 1 ? '' : 's'}` : ''} with the referee. Athletes who did not report are DNS.
          </Text>
          <Button title="Back to the call room list" variant="secondary" onPress={() => router.back()} />
        </Card>
      )}

      {isOpen ? (
        wide ? (
          <View style={s.wideRow}>
            <View style={{ flex: 3, minWidth: 0 }}>{scanner}</View>
            <View style={{ flex: 2, minWidth: 0 }}>{list}</View>
          </View>
        ) : (
          <>
            {scanner}
            {list}
          </>
        )
      ) : (
        rc && list
      )}
    </View>
  );
}

function findEntry(entries: Entry[], ref: { qrToken?: string; bib?: string }, byBib: Map<number, { id: string }>): Entry | null {
  const id = ref.qrToken ? athleteIdFromQr(ref.qrToken) : ref.bib ? byBib.get(Number(ref.bib))?.id ?? null : null;
  if (!id) return null;
  return entries.find((e) => e.profiles?.id === id) || entries.find((e) => e.relay_teams?.relay_members.some((m) => m.profiles?.id === id)) || null;
}

function entryName(e: Entry): string {
  if (e.profiles) return e.profiles.sslc_name;
  const c = e.relay_teams?.squads?.colleges;
  return c ? `${c.code} relay team` : 'Relay team';
}

function entrySub(e: Entry): string {
  if (e.profiles) return [e.profiles.bid_number != null ? `Bib ${e.profiles.bid_number}` : null, e.profiles.squads?.colleges?.code].filter(Boolean).join(' · ');
  const runners = (e.relay_teams?.relay_members || []).filter((m) => !m.is_reserve).map((m) => m.profiles?.sslc_name).filter(Boolean);
  return [e.relay_teams?.squads?.colleges?.name, runners.join(', ')].filter(Boolean).join(' · ');
}

function placeLabel(p: { heat: number; lane: number } | undefined, field: boolean): string | null {
  if (!p) return null;
  return field ? `Order ${p.lane}` : `Heat ${p.heat} · Lane ${p.lane}`;
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}>
      <Text style={s.chipText}>{label}</Text>
    </Pressable>
  );
}

function Count({ label, n, tone }: { label: string; n: number; tone: string }) {
  return (
    <View style={s.count}>
      <Text style={[s.countN, { color: tone }]}>{n}</Text>
      <Text style={s.countL}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  head: { gap: 2 },
  title: { fontSize: 22, fontWeight: '900', color: colors.navy },
  buttons: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' },
  wideRow: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  counts: { flexDirection: 'row', gap: 8 },
  count: { flex: 1, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 10, alignItems: 'center', ...shadow },
  countN: { fontSize: 22, fontWeight: '900' },
  countL: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: '#ead9ac' },
  chipText: { color: colors.navy, fontWeight: '800', fontSize: 14 },
});

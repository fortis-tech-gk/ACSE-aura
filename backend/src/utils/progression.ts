/**
 * What happens when a referee finalizes a heat / flight:
 *
 *   1. The heat is marked COMPLETED (results become public on /api/live/results).
 *   2. When every heat of that round is done, the next round is built automatically
 *      World Athletics style: "Q" on place (the first 2 of each heat; from semi-finals 3 + 2 / 2 + 2
 *      …), then "q" — the fastest losers fill the remaining lanes of the next round. Ties for a Q
 *      place all go through; a tie for the last q place is settled by drawing lots. The next round
 *      is the next stage on the schedule (HEATS → SEMI_FINAL → FINAL), or FINAL when none is
 *      scheduled; more qualifiers than lanes for a final means a semi-final first.
 *      Next-round heats and lanes follow the WA ranking: heat winners by time, then 2nd places by
 *      time, …, then the q athletes by time; inside each heat the best runner takes lane 5, then 4, 3, 6,
 *      then 2, 7, 8, 1.
 *      Throws, long jump and triple jump with more than 8 athletes are one flight of everyone (HEATS);
 *      the best 8 go to a fresh FINAL in reverse order (8th first … the best last). High jump and
 *      pole vault are always one straight FINAL, however many compete (migration 0068).
 *   3. When every section of the FINAL is done, championship points are awarded. A final run
 *      in several sections (e.g. 5000m) is ranked across all sections by time.
 *   4. Live results, leaderboard and schedule caches are cleared, and qualified athletes get a
 *      push notification.
 *
 * Event, stage and heat always come from the database — never from the app (audit #6).
 */
import { supabase } from '../config/supabase';
import { invalidateCache } from '../middleware/cache';
import { invalidateStandings } from './standings-cache';
import { sendPushToProfiles } from './push';
import type { TokenPayload } from '../middleware/auth';
import { notifyPedsResults } from './ped-alerts';
import { recordsBrokenInHeat } from './records';

/** VTU rule: the first 2 of each first-round heat qualify on place (Q); fastest losers (q) fill the lanes */
export const QUALIFY_PER_HEAT = 2;
const STAGE_ORDER = ['HEATS', 'SEMI_FINAL', 'FINAL'] as const;
const DONE = ['COMPLETED', 'OFFICIAL'];

export class ProgressionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type HeatRow = {
  id: string;
  event_id: string;
  stage: string;
  heat_number: number;
  status: string;
  events: { id: string; name: string; code: string; category: string; start_type: string; max_lanes: number | null } | null;
};

/** A referee with assigned events may only write those events (audit #5). Admins may write any. */
export function assertEventScope(user: TokenPayload, eventId: string) {
  if (user.role === 'meet_admin') return;
  const scope = user.scopeEventIds || [];
  if (scope.length && !scope.includes(eventId)) {
    throw new ProgressionError('This event is not assigned to you. Ask the meet office.', 403);
  }
}

/** A referee may only open the heats of their own events (also for reading, not just writing) */
export async function assertHeatScope(user: TokenPayload, heatId: string) {
  if (user.role === 'meet_admin' || !(user.scopeEventIds || []).length) return;
  const { data } = await supabase.from('heats').select('event_id').eq('id', heatId).maybeSingle();
  if (data) assertEventScope(user, data.event_id);
}

/** Heat of a heat_athlete row, for scope and "already finalized" checks on result writes */
export async function heatOfEntry(heatAthleteId: string): Promise<{ id: string; event_id: string; status: string } | null> {
  const { data } = await supabase.from('heat_athletes').select('heats(id, event_id, status)').eq('id', heatAthleteId).maybeSingle();
  const h: any = (data as any)?.heats;
  return (Array.isArray(h) ? h[0] : h) || null;
}

/**
 * Checks before a referee writes a result for an entry: the entry exists, the event is the
 * referee's, and the heat is not finalized yet (audit #4 — results changed after finalizing
 * would not update the medals). Returns the event id.
 */
export async function assertCanWriteEntry(user: TokenPayload, heatAthleteId: string): Promise<string> {
  const heat = await heatOfEntry(heatAthleteId);
  if (!heat) throw new ProgressionError('Entry not found in any heat.', 404);
  assertEventScope(user, heat.event_id);
  if (user.role === 'meet_admin') return heat.event_id;
  if (DONE.includes(heat.status)) {
    throw new ProgressionError('This heat is already finalized. Ask the meet office to reopen it.', 409);
  }
  // Strict call room: no results until the call room has closed, and only for entries that
  // reported (a relay team counts as one entry). Mistakes are corrected by the call room.
  assertCallRoomClosed(heat.status);
  const { data: entry } = await supabase.from('heat_athletes').select('call_room_reported').eq('id', heatAthleteId).maybeSingle();
  if (!entry?.call_room_reported) {
    throw new ProgressionError('This athlete did not report to the call room, so no result can be entered. If that is a mistake, the call room official must correct it first.', 409);
  }
  return heat.event_id;
}

/** Results can be entered only after the call room closed (heat sent to the track) */
export function assertCallRoomClosed(status: string) {
  if (['SCHEDULED', 'DELAYED', 'CALL_ROOM'].includes(status)) {
    throw new ProgressionError("The call room for this heat isn't closed yet. Results can be entered after it closes.", 409);
  }
}

const isTrack = (category: string) => !category.startsWith('field');

/** Finishers of the given heats with their time, best first */
async function trackFinishers(heatIds: string[]) {
  const { data, error } = await supabase
    .from('heat_athletes')
    .select('id, heat_id, profile_id, relay_team_id, track_results(time_seconds, status)')
    .in('heat_id', heatIds);
  if (error) throw new ProgressionError(error.message);
  return (data || [])
    .map((r: any) => {
      const tr = Array.isArray(r.track_results) ? r.track_results[0] : r.track_results;
      return { heatAthleteId: r.id as string, heatId: r.heat_id as string, profileId: r.profile_id as string | null, relayTeamId: r.relay_team_id as string | null, status: tr?.status, time: tr?.time_seconds != null ? Number(tr.time_seconds) : null };
    })
    .filter((r) => r.status === 'FINISHED' && r.time != null)
    .sort((a, b) => a.time! - b.time!);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Best runner of a qualified heat first: lane 5, then 4, 3, 6, then 2, 7, 8, 1 (VTU, 30-11-2026) */
export const LANE_ORDER = [5, 4, 3, 6, 2, 7, 8, 1];

/**
 * Lanes for one heat of seeded runners (best first): the best go to the prime lanes in the order
 * 5, 4, 3, 6, then 2, 7, 8, 1. Fewer than 8 runners still take the lanes in that order. Races with
 * fewer lanes than 8 use the lanes nearest the middle first. Non-lane races get start positions
 * 1..n by seed.
 */
export function assignLanes(seeded: string[], lanes: boolean, maxLanes: number): Map<string, number> {
  const out = new Map<string, number>();
  if (!lanes) {
    seeded.forEach((id, i) => out.set(id, i + 1));
    return out;
  }
  const order =
    maxLanes >= 8
      ? LANE_ORDER
      : Array.from({ length: maxLanes }, (_, i) => i + 1).sort((a, b) => Math.abs(a - (maxLanes + 1) / 2) - Math.abs(b - (maxLanes + 1) / 2) || a - b);
  seeded.forEach((id, i) => out.set(id, i < order.length ? order[i] : maxLanes + (i - order.length) + 1));
  return out;
}

type Finisher = { heatId: string; profileId: string | null; relayTeamId: string | null; time: number | null };
export type Qualified<F extends Finisher> = F & { qual: 'Q' | 'q'; placeInHeat: number };

/**
 * How many qualify on place from each heat of a round, and how many places the next round has.
 *  - From the first round: the first QUALIFY_PER_HEAT (2) of each heat; the next round is filled up
 *    to its lanes (nextHeats × lanes) with the fastest losers.
 *  - From semi-finals into the final (World Athletics standard, 8 lanes): 2 semis → first 3 + 2
 *    fastest, 3 semis → first 2 + 2 fastest, 4 semis → first 2, 5+ semis → winners + fastest.
 */
export function qualifyPlan(stage: string, heatsInRound: number, nextHeats: number, lanes: number): { perHeat: number; slots: number } {
  const slots = Math.max(1, nextHeats) * lanes;
  if (stage !== 'SEMI_FINAL') return { perHeat: QUALIFY_PER_HEAT, slots };
  const s = Math.max(1, heatsInRound);
  if (s === 1) return { perHeat: lanes, slots };
  if (s === 2) return { perHeat: Math.max(1, Math.floor(lanes / 2) - 1), slots };
  return { perHeat: Math.max(1, Math.floor(lanes / s)), slots };
}

/**
 * Q / q qualifiers of a finished round, in World Athletics ranking order (heat winners by time,
 * then 2nd places by time, …, then the q athletes by time).
 *  - Q: place in heat <= perHeat. Equal times share a place, so a tie for the last Q place all go through.
 *  - q: the fastest of the rest, until `slots` are filled. A tie for the last q place is settled by lot.
 *  - If ties make Q alone overflow the slots, the last Q place is settled by lot too.
 */
export function qualifyRound<F extends Finisher>(heatIds: string[], finishers: F[], perHeat: number, slots: number, lot: () => number = Math.random): Qualified<F>[] {
  const withPlace: Qualified<F>[] = [];
  for (const id of heatIds) {
    const inHeat = finishers.filter((f) => f.heatId === id && f.time != null).sort((a, b) => a.time! - b.time!);
    inHeat.forEach((f, i) => {
      const place = i > 0 && inHeat[i - 1].time === f.time ? withPlace[withPlace.length - 1].placeInHeat : i + 1;
      withPlace.push({ ...f, placeInHeat: place, qual: place <= perHeat ? 'Q' : 'q' });
    });
  }
  const byLot = <T extends Qualified<F>>(list: T[], key: (x: T) => number[]) =>
    list
      .map((x) => ({ x, k: key(x), r: lot() }))
      .sort((a, b) => {
        for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return a.k[i] - b.k[i];
        return a.r - b.r;
      })
      .map((y) => y.x);

  const bigQ = byLot(withPlace.filter((f) => f.qual === 'Q'), (f) => [f.placeInHeat, f.time!]).slice(0, slots);
  const room = Math.max(0, slots - bigQ.length);
  const smallQ = byLot(withPlace.filter((f) => f.qual === 'q'), (f) => [f.time!]).slice(0, room);
  return [...bigQ, ...smallQ];
}

/** Serpentine seeding of ids (best first) into n heats: 1,2,3 / 6,5,4 / 7,8,9 … */
export function seedHeats(ids: string[], n: number): string[][] {
  const perHeat: string[][] = Array.from({ length: n }, () => []);
  ids.forEach((id, i) => {
    const row = Math.floor(i / n);
    perHeat[row % 2 === 0 ? i % n : n - 1 - (i % n)].push(id);
  });
  return perHeat;
}


/** Field events: places in the final (VTU, 30-11-2026) */
export const FIELD_FINALISTS = 8;

/**
 * A throw / jump flight of everyone (stage HEATS) is followed by a FINAL of the best 8. The final is
 * a fresh competition (marks of the heat do not carry over). Order of the final = reverse
 * ranking: the 8th of the heat goes first, the best goes last. Equal places at the 8th all go through.
 */
async function buildFieldFinal(heat: HeatRow, roundHeats: HeatRow[]) {
  if (heat.stage !== 'HEATS') return null;
  const ev = heat.events!;

  // Results of the (single) heat of everyone
  const { data: st, error: stErr } = await supabase.rpc('compute_field_standings', { p_heat_id: roundHeats[0].id });
  if (stErr) throw new ProgressionError(`Could not rank the heat: ${stErr.message}`);
  const ranked = (((st as any)?.standings || []) as any[]).filter((r) => r.best_mark != null && Number(r.rank) <= FIELD_FINALISTS);
  if (!ranked.length) throw new ProgressionError('No valid marks in the heat, so there is no final to build.');

  const { data: items } = await supabase.from('schedule_items').select('id, stage').eq('event_id', ev.id);
  const scheduleItemId = (items || []).find((i: any) => i.stage === 'FINAL')?.id ?? (items || [])[0]?.id ?? null;

  const { data: existing } = await supabase.from('heats').select('id, status, heat_athletes(id, profile_id, field_attempts(id), vertical_jump_attempts(id))').eq('event_id', ev.id).eq('stage', 'FINAL');
  const alreadyIn = new Set<string>();
  for (const h of (existing || []) as any[]) for (const a of h.heat_athletes || []) alreadyIn.add(String(a.profile_id));
  const count = (v: any) => (Array.isArray(v) ? v.length : v ? 1 : 0);
  // The final opens ON_TRACK (below), so "started" means a final trial has been recorded, or the final is finished
  const started = (existing || []).some((h: any) => ['COMPLETED', 'OFFICIAL'].includes(h.status) || (h.heat_athletes || []).some((a: any) => count(a.field_attempts) + count(a.vertical_jump_attempts) > 0));
  if (started) return { nextStage: 'FINAL', skipped: 'The final has already started — not rebuilt.' };

  // Q marks on the heat's start list
  const heatAthleteIds = ranked.map((r) => r.heat_athlete_id as string);
  await supabase.from('heat_athletes').update({ qualified_as: null }).eq('heat_id', roundHeats[0].id);
  const { error: qErr } = await supabase.from('heat_athletes').update({ qualified_as: 'Q' }).in('id', heatAthleteIds);
  if (qErr) throw new ProgressionError(`Could not mark the finalists: ${qErr.message}`);

  if ((existing || []).length) {
    const { error } = await supabase.from('heats').delete().in('id', (existing || []).map((h: any) => h.id));
    if (error) throw new ProgressionError(`Could not clear the old FINAL draft: ${error.message}`);
  }

  // The final runs in the same slot, straight after the flight: the finalists are already at the pit and
  // reported for the flight, so there is no second call room. Opened ON_TRACK, everyone reported (as the
  // roll call's prepare does for a first round), so the referee can start at once.
  const now = new Date().toISOString();
  const { data: h, error } = await supabase
    .from('heats')
    .insert({ event_id: ev.id, stage: 'FINAL', heat_number: 1, status: 'ON_TRACK', schedule_item_id: scheduleItemId, call_room_opened_at: now, call_room_closed_at: now })
    .select('id')
    .single();
  if (error || !h) throw new ProgressionError(`Could not create the FINAL: ${error?.message}`);

  // Worst finalist first, best last (ties by lot)
  const order = shuffle(ranked).sort((a, b) => Number(b.rank) - Number(a.rank));
  const rows = order.map((r, i) => ({ heat_id: h.id, profile_id: r.profile_id, lane_number: i + 1, seed_mark: String(r.best_mark ?? ''), call_room_reported: true, call_room_reported_at: now }));
  const { data: placed, error: insErr } = await supabase.from('heat_athletes').insert(rows).select('id');
  if (insErr) throw new ProgressionError(`Could not place the finalists: ${insErr.message}`);
  const { error: inspErr } = await supabase.from('call_room_inspections').upsert(
    (placed || []).map((p: any) => ({ heat_athlete_id: p.id, reported_status: 'REPORTED', notes: 'Reported for the qualifying flight (same slot)', inspected_at: now })),
    { onConflict: 'heat_athlete_id' }
  );
  if (inspErr) throw new ProgressionError(`Could not mark the finalists reported: ${inspErr.message}`);

  const fresh = order.filter((r) => !alreadyIn.has(String(r.profile_id))).map((r) => r.profile_id as string);
  sendPushToProfiles(fresh, {
    title: `✅ Qualified — ${ev.name}`,
    body: 'You are through to the final. Check the app for your order.',
    data: { kind: 'qualified', eventId: ev.id },
  }).catch(() => {});

  return { nextStage: 'FINAL', heats: [{ heatId: h.id, heatNumber: 1, entries: rows.length }], qualified: rows.length };
}

/** 800m to 10000m: the referee decides the heats and the qualifiers (same rule as is_referee_split_event, 0071) */
export const isRefereeSplitEvent = (code: string | null | undefined) => /^(800M|1500M|3000|5000M|10000M)/i.test(String(code || ''));

/** Same rule as is_heat_event() in the database: the events whose heats the photo finish vendor makes in MANUAL mode */
export const isPhotoFinishEvent = (code: string | null | undefined) => /^(100M|200M|400M|800M|1500M|110H|100H|400H|4X)/i.test(String(code || ''));

export async function photoFinishManual(code: string | null | undefined) {
  if (!isPhotoFinishEvent(code)) return false;
  const { data } = await supabase.from('meet_settings').select('photo_finish_mode').limit(1).maybeSingle();
  return data?.photo_finish_mode === 'MANUAL';
}

/** Most athletes released together in one heat of those races. The 20km walk and half marathon have no limit. */
export const MAX_PER_MASS_HEAT = 25;

/** The referee's qualification rule entered at the roll call, when the first round was split into heats */
async function refereeRule(eventId: string, code: string) {
  if (!isRefereeSplitEvent(code)) return null;
  const { data, error } = await supabase.from('roll_calls').select('q_per_heat, q_fastest').eq('event_id', eventId).eq('status', 'DRAWN').gt('referee_heats', 1).maybeSingle();
  // Falling back to the standard rule here would build the wrong final
  if (error) throw new ProgressionError(`Could not read the referee's qualification rule: ${error.message}`, 503);
  return data ? { perHeat: Number(data.q_per_heat) || 0, fastest: Number(data.q_fastest) || 0 } : null;
}

/** Build the next round from a completed round. Returns null when it cannot or need not be built. */
async function buildNextRound(heat: HeatRow, roundHeats: HeatRow[]) {
  const ev = heat.events!;
  if (!isTrack(ev.category)) return buildFieldFinal(heat, roundHeats);
  const cur = STAGE_ORDER.indexOf(heat.stage as any);
  if (cur < 0 || heat.stage === 'FINAL') return null;

  const lanes = ev.start_type === 'lanes';
  const maxLanes = ev.max_lanes || 8;

  const finishers = await trackFinishers(roundHeats.map((h) => h.id));
  if (!finishers.length) throw new ProgressionError('No finishers to qualify for the next round.');
  const referee = heat.stage === 'HEATS' ? await refereeRule(ev.id, ev.code) : null;
  // Qualifiers on place alone, to decide whether a semi-final is needed
  const onPlace = qualifyRound(roundHeats.map((h) => h.id), finishers, referee ? referee.perHeat : heat.stage === 'HEATS' ? QUALIFY_PER_HEAT : maxLanes, Number.MAX_SAFE_INTEGER).filter((f) => f.qual === 'Q').length;

  // Next stage on the schedule for this event (fallback: FINAL)
  const { data: items } = await supabase.from('schedule_items').select('id, stage').eq('event_id', ev.id);
  const scheduled = new Set((items || []).map((i: any) => i.stage));
  let nextStage = STAGE_ORDER.slice(cur + 1).find((s) => scheduled.has(s)) || 'FINAL';
  // More qualifiers than lanes for a lane-race final: run a semi-final first (best 2 of each semi go
  // through), even if the order of events has none. Only possible after the heats, not after a semi.
  // (800m is a "waterfall" start run in lanes too, so it counts; 1500m and up are mass starts.)
  // 1500m is a mass start but is drawn in heats of 8, so its rounds are capped the same way.
  const inLanes = lanes || ev.start_type === 'waterfall' || ev.start_type === 'mass';
  if (inLanes && nextStage === 'FINAL' && heat.stage === 'HEATS' && onPlace > maxLanes) nextStage = 'SEMI_FINAL';
  // The referee's rule goes straight to one final of everyone who qualifies
  if (referee) nextStage = 'FINAL';
  // Semi-finals: enough heats for every Q (12 Q → 2 semis of 8; the other 4 places go to q).
  // A final is one race of maxLanes. Non-lane races (none today) stay one race.
  const nHeats = inLanes && nextStage !== 'FINAL' ? Math.max(1, Math.ceil(onPlace / maxLanes)) : 1;
  const plan = referee
    ? { perHeat: referee.perHeat, slots: onPlace + referee.fastest }
    : inLanes
    ? qualifyPlan(heat.stage, roundHeats.length, nHeats, maxLanes)
    : { perHeat: heat.stage === 'HEATS' ? QUALIFY_PER_HEAT : maxLanes, slots: Number.MAX_SAFE_INTEGER };
  const qualified = qualifyRound(roundHeats.map((h) => h.id), finishers, plan.perHeat, plan.slots);
  const scheduleItemId = (items || []).find((i: any) => i.stage === nextStage)?.id ?? null;

  // Already built and under way? Leave it alone.
  const { data: existing } = await supabase.from('heats').select('id, status, heat_athletes(id, profile_id, relay_team_id, track_results(id))').eq('event_id', ev.id).eq('stage', nextStage);
  // Who was already in an earlier build of the next round (already told "qualified")
  const alreadyIn = new Set<string>();
  for (const h of (existing || []) as any[]) for (const a of h.heat_athletes || []) alreadyIn.add(String(a.relay_team_id || a.profile_id));
  const started = (existing || []).some((h: any) => h.status !== 'SCHEDULED' || (h.heat_athletes || []).some((a: any) => (Array.isArray(a.track_results) ? a.track_results.length : a.track_results)));
  if (started) return { nextStage, skipped: 'The next round has already started — not rebuilt.' };

  // Q / q marks on this round's start list (cleared first, in case the round is rebuilt)
  const roundIds = roundHeats.map((h) => h.id);
  await supabase.from('heat_athletes').update({ qualified_as: null }).in('heat_id', roundIds);
  for (const mark of ['Q', 'q'] as const) {
    const ids = qualified.filter((x) => x.qual === mark).map((x) => x.heatAthleteId);
    if (ids.length) {
      const { error: qErr } = await supabase.from('heat_athletes').update({ qualified_as: mark }).in('id', ids);
      if (qErr) throw new ProgressionError(`Could not mark the qualifiers: ${qErr.message}`);
    }
  }

  // Photo finish MANUAL mode: the vendor makes the next round too. Only the Q / q marks are set here;
  // the admin types lane + bib of the next round in Admin > Photo Finish.
  // Only the vendor's events: 5000m / 10000m heats still get their final from the app.
  if (await photoFinishManual(ev.code)) {
    return { nextStage, manual: true, qualified: qualified.length, note: 'Manual photo finish mode: enter the next round (lane and bib) in Admin > Photo Finish.' };
  }

  const perHeat = seedHeats(qualified.map((q) => (q.profileId || q.relayTeamId)!), nHeats);

  // Replace any not-started draft of the next round, then create it
  if ((existing || []).length) {
    const { error } = await supabase.from('heats').delete().in('id', (existing || []).map((h: any) => h.id));
    if (error) throw new ProgressionError(`Could not clear the old ${nextStage} draft: ${error.message}`);
  }
  const relay = ev.category === 'relay';

  const created: { heatId: string; heatNumber: number; entries: number }[] = [];
  for (let n = 0; n < nHeats; n++) {
    const { data: h, error } = await supabase
      .from('heats')
      .insert({ event_id: ev.id, stage: nextStage, heat_number: n + 1, status: 'SCHEDULED', schedule_item_id: scheduleItemId })
      .select('id')
      .single();
    if (error || !h) throw new ProgressionError(`Could not create the ${nextStage} heat: ${error?.message}`);
    const laneOf = assignLanes(perHeat[n], lanes, maxLanes);
    const rows = perHeat[n].map((id) => {
      const q = qualified.find((x) => (x.profileId || x.relayTeamId) === id)!;
      return {
        heat_id: h.id,
        profile_id: relay ? null : id,
        relay_team_id: relay ? id : null,
        lane_number: laneOf.get(id)!,
        seed_mark: q.time != null ? q.time.toFixed(2) : '',
      };
    });
    const { error: insErr } = await supabase.from('heat_athletes').insert(rows);
    if (insErr) throw new ProgressionError(`Could not place qualifiers: ${insErr.message}`);
    created.push({ heatId: h.id, heatNumber: n + 1, entries: rows.length });
  }

  // Tell the qualified athletes (relays: every runner of the team) — only those not told already
  // when this round was built before (a re-finalize rebuilds an unstarted round; audit 26 Nov L7)
  const fresh = qualified.filter((q) => !alreadyIn.has(String(relay ? q.relayTeamId : q.profileId)));
  const profileIds = !fresh.length
    ? []
    : relay
      ? ((await supabase.from('relay_members').select('profile_id').in('relay_team_id', fresh.map((q) => q.relayTeamId!))).data || []).map((m: any) => m.profile_id)
      : fresh.map((q) => q.profileId!);
  const stageName = nextStage === 'FINAL' ? 'the final' : 'the semi-final';
  sendPushToProfiles(profileIds, {
    title: `✅ Qualified — ${ev.name}`,
    body: `You are through to ${stageName}. Check the app for your heat and lane.`,
    data: { kind: 'qualified', eventId: ev.id },
  }).catch(() => {});

  return { nextStage, heats: created, qualified: qualified.length };
}

/**
 * Points for a FINAL. The database ranks every section of the final together by time
 * (audit #3), lets ties share a place, and recalculates by itself if a result is edited later.
 */
async function awardPoints(heat: HeatRow) {
  const { data, error } = await supabase.rpc('allocate_event_points', { p_event_id: heat.event_id, p_heat_id: heat.id });
  if (error) throw new ProgressionError(`Results saved, but points could not be awarded: ${error.message}`);
  return data;
}

/**
 * Refuses to finalize a heat whose results are not in:
 *  - track (incl. relays): every athlete who reported needs a time, DNS, DNF or DQ
 *    (call-room no-shows / scratches are already DNS in call_room_inspections);
 *  - field and combined events: at least one mark must be entered.
 */
async function assertResultsEntered(h: HeatRow) {
  const { data, error } = await supabase
    .from('heat_athletes')
    .select('id, track_results(id), field_attempts(id), vertical_jump_attempts(id), combined_results(id), call_room_inspections(reported_status)')
    .eq('heat_id', h.id);
  if (error) throw new ProgressionError(`Could not check the results: ${error.message}`, 503);
  const rows = (data || []) as any[];
  const count = (v: any) => (Array.isArray(v) ? v.length : v ? 1 : 0);
  const hasResult = (r: any) =>
    count(r.track_results) + count(r.field_attempts) + count(r.vertical_jump_attempts) + count(r.combined_results) > 0;
  const outAtCallRoom = (r: any) => {
    const i = Array.isArray(r.call_room_inspections) ? r.call_room_inspections[0] : r.call_room_inspections;
    return !!i?.reported_status && i.reported_status !== 'REPORTED';
  };

  if (!rows.some(hasResult)) {
    throw new ProgressionError('No results are entered for this heat yet. Enter them first, or ask the meet office.', 409);
  }
  const category = h.events?.category || '';
  // Long races without heats (5000m, 10000m, walk, half marathon): the referee records only the
  // runners placed (top 10 on the finish-order sheet); the rest of the field has no result and is not placed
  const single =
    ['mass', 'road'].includes(String(h.events?.start_type || '')) &&
    !/^(100M|200M|400M|800M|1500M|110H|100H|400H|4X)/i.test(String(h.events?.code || ''));
  if (isTrack(category) && category !== 'combined' && !single) {
    const missing = rows.filter((r) => !hasResult(r) && !outAtCallRoom(r)).length;
    if (missing > 0) {
      throw new ProgressionError(
        `${missing} athlete${missing === 1 ? '' : 's'} in this heat ${missing === 1 ? 'has' : 'have'} no result. Enter a time, DNS, DNF or DQ for each, then finalize.`,
        409
      );
    }
  }
}

/** Finalize a heat and run everything that follows from it. */
export async function finalizeHeat(
  heatId: string,
  user: TokenPayload,
  claimed: { eventId?: unknown; stage?: unknown } = {},
) {
  const { data: heat, error } = await supabase
    .from('heats')
    .select('id, event_id, stage, heat_number, status, events(id, name, code, category, start_type, max_lanes)')
    .eq('id', heatId)
    .maybeSingle();
  if (error) throw new ProgressionError(error.message);
  if (!heat) throw new ProgressionError('Heat not found.', 404);
  const h = { ...(heat as any), events: Array.isArray((heat as any).events) ? (heat as any).events[0] : (heat as any).events } as HeatRow;
  // The app may say which event / stage it thinks this is; a mismatch means the wrong heat (audit #6)
  if (claimed.eventId != null && claimed.eventId !== '' && String(claimed.eventId) !== h.event_id) {
    throw new ProgressionError('This heat belongs to a different event. Reload the heat list and try again.', 409);
  }
  if (claimed.stage != null && claimed.stage !== '' && String(claimed.stage) !== h.stage) {
    throw new ProgressionError(`This heat is a ${h.stage}, not a ${String(claimed.stage)}. Reload the heat list and try again.`, 409);
  }
  assertEventScope(user, h.event_id);
  if (user.role !== 'meet_admin') assertCallRoomClosed(h.status);
  // A mis-tap must not finish a heat with no (or missing) results — it would lock the heat with
  // nobody ranked (audit F-6 / 26 Nov M1). The meet office can still force it.
  if (!DONE.includes(h.status) && user.role !== 'meet_admin') await assertResultsEntered(h);

  if (!DONE.includes(h.status)) {
    const { error: upErr } = await supabase.from('heats').update({ status: 'COMPLETED' }).eq('id', heatId);
    if (upErr) throw new ProgressionError(`Could not mark the heat done: ${upErr.message}`);
    h.status = 'COMPLETED';
  }

  // Every heat of this round
  const { data: round } = await supabase.from('heats').select('id, event_id, stage, heat_number, status').eq('event_id', h.event_id).eq('stage', h.stage);
  const roundHeats = ((round || []) as any[]).map((r) => ({ ...r, events: h.events })) as HeatRow[];
  const waiting = roundHeats.filter((r) => !DONE.includes(r.status)).map((r) => r.heat_number);

  let nextRound: any = null;
  let pointsAwarded: any = null;
  if (!waiting.length) {
    // A combined event (decathlon / heptathlon) is one competition: points follow its last heat
    if (h.stage === 'FINAL' || h.events?.category === 'combined') pointsAwarded = await awardPoints(h);
    else nextRound = await buildNextRound(h, roundHeats);
  }

  invalidateStandings(); // else the response cache refills from 10-s-old standings (audit 26 Nov M4)
  invalidateCache('live');
  invalidateCache('leaderboard');
  invalidateCache('schedule');
  notifyPedsResults(heatId);
  // VTU / national records beaten in this heat: the referee's app shows a popup
  const recordsBroken = await recordsBrokenInHeat(heatId, h.events);

  return {
    success: true,
    recordsBroken,
    heatId,
    status: 'COMPLETED',
    stage: h.stage,
    roundComplete: !waiting.length,
    waitingFor: waiting.sort((a, b) => a - b),
    nextRound,
    pointsAwarded,
    photoFinishManual: h.stage !== 'FINAL' && (await photoFinishManual(h.events?.code)),
    published: true,
  };
}

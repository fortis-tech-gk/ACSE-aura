import { Router, Response } from 'express';
import { supabase } from '../config/supabase';
import { authenticate, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { invalidateCache } from '../middleware/cache';
import { resolveAthlete } from '../utils/athlete-resolve';
import { assertEventScope, isRefereeSplitEvent, MAX_PER_MASS_HEAT, photoFinishManual, ProgressionError } from '../utils/progression';
import { signPhotoFieldsDeep, signPhotoUrl } from '../utils/photo-links';
import { sendPushToProfiles } from '../utils/push';
import { fetchAll } from '../utils/fetch-all';
import { istIso } from './officials.routes';
import { notifyPedsRollCallClosed } from '../utils/ped-alerts';
import { sendDbError } from '../utils/db-error';
import { isMixedRelay, mixedRelayScan, withMixedRunners } from '../utils/mixed-relay';

/**
 * Event roll call (first round of an event, 25-11-2026):
 *   1. The call room opens the roll call: every eligible entrant of the event is on it.
 *   2. Athletes scan in (a relay team reports when any of its runners scans). A reserve of the same
 *      college can come in for an absent athlete.
 *   3. The heats come from the photo finish start list, loaded ahead (heats.premade, migration
 *      0077). At the start time the API closes them (utils/start-list.ts): present on the roll call
 *      = in their lane, everyone else DNS, and they go to the referee. The call room no longer
 *      prepares heats (6-12-2026); /prepare is kept for combined events only.
 * Later rounds keep the per-heat call room (/api/callroom/heats/...).
 */
export const rollCallRouter = Router();
rollCallRouter.use(authenticate);
rollCallRouter.use(requireRole(['meet_admin', 'call_room_official']));

const STAGE_RANK: Record<string, number> = { QUALIFYING: 1, HEATS: 1, SEMI_FINAL: 2, FINAL: 3 };
const DEFAULT_CALL_ROOM_LEAD_MIN = 45;

function sendError(res: Response, err: any) {
  return res.status(err instanceof ProgressionError ? err.status : 500).json({ error: err.message });
}

function kindOf(category: string) {
  if (category === 'relay') return 'relay';
  if (category === 'field_vertical_jump') return 'vertical';
  if (category.startsWith('field')) return 'field';
  if (category === 'combined') return 'combined';
  return 'track';
}

async function rollCallOf(eventId: string, stage: string) {
  const { data } = await supabase.from('roll_calls').select('id, event_id, stage, status, opened_at, drawn_at, num_heats').eq('event_id', eventId).eq('stage', stage).maybeSingle();
  return data;
}

/**
 * GET /api/callroom/rollcalls
 * The first round of every event (combined events too, since 0073: one group), with its time and roll call state:
 * NOT_OPEN, OPEN, DRAWN (heats prepared here) or UNDER_WAY (heats drawn by the meet office and started).
 */
rollCallRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const [items, rollCalls, heats] = await Promise.all([
      fetchAll<any>((from, to) =>
        supabase
          .from('schedule_items')
          .select('id, event_id, stage, scheduled_time, call_room_time, schedule_sessions(session_date), events(id, name, code, gender, category)')
          .order('id')
          .range(from, to) as any
      ),
      fetchAll<any>((from, to) => supabase.from('roll_calls').select('id, event_id, stage, status, num_heats, roll_call_entries(status)').order('id').range(from, to) as any),
      fetchAll<any>((from, to) => supabase.from('heats').select('event_id, stage, status, premade').order('id').range(from, to) as any),
    ]);
    const scope = req.user!.role === 'meet_admin' ? [] : req.user!.scopeEventIds || [];

    // First round of each event = the earliest stage on the schedule
    const first = new Map<string, any>();
    for (const i of items) {
      const ev = i.events;
      if (!ev || !(i.stage in STAGE_RANK)) continue;
      if (scope.length && !scope.includes(i.event_id)) continue;
      const prev = first.get(i.event_id);
      if (!prev || STAGE_RANK[i.stage] < STAGE_RANK[prev.stage]) first.set(i.event_id, i);
    }

    const list = [...first.values()].map((i) => {
      const date = i.schedule_sessions?.session_date || null;
      const startAt = istIso(date, i.scheduled_time);
      let callRoomAt = istIso(date, i.call_room_time);
      if (!callRoomAt && startAt) callRoomAt = new Date(new Date(startAt).getTime() - DEFAULT_CALL_ROOM_LEAD_MIN * 60000).toISOString();
      const rc = rollCalls.find((r) => r.event_id === i.event_id && r.stage === i.stage);
      const started = heats.some((h) => h.event_id === i.event_id && h.stage === i.stage && h.status !== 'SCHEDULED');
      const entries: { status: string }[] = rc?.roll_call_entries || [];
      return {
        eventId: i.event_id,
        eventName: i.events.name,
        eventCode: i.events.code,
        gender: i.events.gender,
        category: i.events.category,
        kind: kindOf(i.events.category),
        stage: i.stage,
        startAt,
        callRoomAt,
        state: rc ? rc.status : started ? 'UNDER_WAY' : 'NOT_OPEN',
        entries: entries.length,
        reported: entries.filter((e) => e.status === 'REPORTED').length,
        numHeats: rc?.num_heats ?? null,
        premade: heats.some((h) => h.event_id === i.event_id && h.stage === i.stage && h.premade),
      };
    });
    list.sort((a, b) => (a.startAt && b.startAt ? a.startAt.localeCompare(b.startAt) : a.startAt ? -1 : b.startAt ? 1 : a.eventName.localeCompare(b.eventName)));
    return res.json({ generatedAt: new Date().toISOString(), rollCalls: list });
  } catch (err: any) {
    return sendError(res, err);
  }
});

/** POST /api/callroom/rollcalls/open  { eventId, stage } — opens (or refreshes) the roll call */
rollCallRouter.post('/open', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const eventId = String(req.body?.eventId || '');
    const stage = String(req.body?.stage || 'HEATS');
    if (!eventId) return res.status(400).json({ error: 'eventId is required.' });
    assertEventScope(req.user!, eventId);
    const { data, error } = await supabase.rpc('open_roll_call', { p_event_id: eventId, p_stage: stage, p_official_id: req.user!.entityId });
    if (error) return sendDbError(res, error);
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return sendError(res, err);
  }
});

/** The start-list (premade) heats of a round: heat + lane of everyone, and the round's start time */
async function premadeRound(eventId: string, stage: string) {
  const [{ data: heats }, { data: items }] = await Promise.all([
    supabase.from('heats').select('heat_number, premade, heat_athletes(profile_id, relay_team_id, lane_number)').eq('event_id', eventId).eq('stage', stage),
    supabase.from('schedule_items').select('scheduled_time, schedule_sessions(session_date)').eq('event_id', eventId).eq('stage', stage),
  ]);
  const placeOf = new Map<string, { heat: number; lane: number }>();
  let premade = false;
  for (const h of (heats || []) as any[]) {
    if (!h.premade) continue;
    premade = true;
    for (const a of h.heat_athletes || []) placeOf.set(String(a.relay_team_id || a.profile_id), { heat: h.heat_number, lane: a.lane_number });
  }
  let startAt: string | null = null;
  for (const i of (items || []) as any[]) {
    const s = istIso((Array.isArray(i.schedule_sessions) ? i.schedule_sessions[0] : i.schedule_sessions)?.session_date, i.scheduled_time);
    if (s && (!startAt || s < startAt)) startAt = s;
  }
  return { premade, startAt, placeOf };
}

const ENTRY_SELECT = `
  id, status, reported_at, notes, substituted_for,
  profiles!roll_call_entries_profile_id_fkey(id, sslc_name, bid_number, photo_url, squad_id, squads(colleges(name, code))),
  relay_teams(id, squads(colleges(name, code)), relay_members(id, leg_order, is_reserve, profiles(id, sslc_name, bid_number)))
`;

/**
 * GET /api/callroom/rollcalls/:eventId?stage=HEATS
 * The roll call with every entrant and their status; reserves who could come in for each absent athlete.
 */
rollCallRouter.get('/:eventId', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { eventId } = req.params;
    const stage = String(req.query.stage || 'HEATS');
    assertEventScope(req.user!, eventId);
    const { data: event } = await supabase.from('events').select('id, name, code, gender, category, max_lanes').eq('id', eventId).maybeSingle();
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    const rc = await rollCallOf(eventId, stage);
    const manualHeats = await photoFinishManual(event.code);
    const start = await premadeRound(eventId, stage);
    if (!rc) return res.json({ event, stage, manualHeats, ...start, rollCall: null, entries: [], reserves: {} });

    const { data: entries, error } = await supabase.from('roll_call_entries').select(ENTRY_SELECT).eq('roll_call_id', rc.id);
    if (error) return sendDbError(res, error);
    const rows = (entries || []) as any[];
    rows.sort((a, b) => {
      const ca = a.profiles?.squads?.colleges?.code || a.relay_teams?.squads?.colleges?.code || '';
      const cb = b.profiles?.squads?.colleges?.code || b.relay_teams?.squads?.colleges?.code || '';
      return ca.localeCompare(cb) || (a.profiles?.bid_number ?? 0) - (b.profiles?.bid_number ?? 0);
    });

    // Reserves of the same squad registered for this event, not on the roll call yet
    const reserves: Record<string, { id: string; name: string; bib: number | null }[]> = {};
    if (rc.status === 'OPEN' && event.category !== 'relay') {
      const { data: regs } = await supabase
        .from('registrations')
        .select('profiles(id, sslc_name, bid_number, squad_id, accreditation_status, squads(payment_status))')
        .eq('event_id', eventId)
        .eq('kind', 'reserve');
      const onList = new Set(rows.map((r) => r.profiles?.id).filter(Boolean));
      const pool = ((regs || []) as any[])
        .map((r) => r.profiles)
        .filter((p) => p && p.accreditation_status === 'ACCREDITED' && p.squads?.payment_status === 'VERIFIED' && !onList.has(p.id));
      for (const r of rows) {
        if (!r.profiles || r.status === 'REPORTED') continue;
        const mine = pool.filter((p) => p.squad_id === r.profiles.squad_id);
        if (mine.length) reserves[r.id] = mine.map((p) => ({ id: p.id, name: p.sslc_name, bib: p.bid_number }));
      }
    }

    // Start-list heat and lane of each entry (a reserve who came in: the absent athlete's)
    const places: Record<string, { heat: number; lane: number }> = {};
    for (const r of rows) {
      const key = r.relay_teams?.id || r.substituted_for || r.profiles?.id;
      const own = r.profiles?.id ? start.placeOf.get(r.profiles.id) : null;
      const p = own || (key ? start.placeOf.get(key) : null);
      if (p) places[r.id] = p;
    }

    if (event.category === 'relay' && event.gender === 'mixed') await withMixedRunners(rows.map((r) => r.relay_teams), stage);
    await signPhotoFieldsDeep(rows);
    return res.json({ event, stage, manualHeats, premade: start.premade, startAt: start.startAt, rollCall: rc, entries: rows, reserves, places });
  } catch (err: any) {
    return sendError(res, err);
  }
});

/**
 * POST /api/callroom/rollcalls/scan  { eventId, stage, qrToken | bib | athleteId, actedAt }
 * Marks the athlete (or their relay team) REPORTED. Safe to repeat.
 */
rollCallRouter.post('/scan', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const eventId = String(req.body?.eventId || '');
    const stage = String(req.body?.stage || 'HEATS');
    if (!eventId) return res.status(400).json({ error: 'eventId is required.' });
    assertEventScope(req.user!, eventId);
    const rc = await rollCallOf(eventId, stage);
    if (!rc) return res.status(409).json({ error: 'Open the roll call first.' });
    if (rc.status !== 'OPEN') return res.status(409).json({ error: 'The call room for this event has closed. Athletes who did not report are DNS.' });

    const who = await resolveAthlete(req.body);
    if (!who.ok) return res.status(who.status).json({ error: who.error });

    const { data: prof } = await supabase.from('profiles').select('sslc_name, bid_number, photo_url, squads(colleges(code))').eq('id', who.athleteId).maybeSingle();
    const athlete = {
      id: who.athleteId,
      name: prof?.sslc_name || 'Athlete',
      bib: prof?.bid_number ?? null,
      college: (prof as any)?.squads?.colleges?.code || null,
      photoUrl: await signPhotoUrl(prof?.photo_url),
    };

    // Mixed relay (0084): any athlete of the college, max 4 runners, 2 men + 2 women
    if (await isMixedRelay(eventId)) {
      const mix = await mixedRelayScan(eventId, stage, who.athleteId, req.user!.entityId);
      if (!mix.ok) return res.status(409).json({ error: mix.error, athlete });
      let { data: team } = await supabase.from('roll_call_entries').select('id, status').eq('roll_call_id', rc.id).eq('relay_team_id', mix.teamId).maybeSingle();
      if (!team) {
        await supabase.rpc('open_roll_call', { p_event_id: eventId, p_stage: stage, p_official_id: req.user!.entityId });
        ({ data: team } = await supabase.from('roll_call_entries').select('id, status').eq('roll_call_id', rc.id).eq('relay_team_id', mix.teamId).maybeSingle());
      }
      if (!team) {
        await supabase.from('mixed_relay_runners').delete().eq('relay_team_id', mix.teamId).eq('stage', stage).eq('profile_id', who.athleteId);
        return res.status(404).json({ error: `${mix.college} is not on the mixed relay start list. Ask the meet office.`, athlete });
      }
      if (team.status === 'SCRATCH') {
        await supabase.from('mixed_relay_runners').delete().eq('relay_team_id', mix.teamId).eq('stage', stage).eq('profile_id', who.athleteId);
        return res.status(409).json({ error: 'This team was marked scratched earlier. Change it in the list if this is wrong.', athlete });
      }
      if (team.status !== 'REPORTED') {
        const { error } = await supabase
          .from('roll_call_entries')
          .update({ status: 'REPORTED', reported_at: new Date().toISOString(), marked_by: req.user!.entityId, notes: 'Mixed relay: runners scanned in' })
          .eq('id', team.id);
        if (error) return sendDbError(res, error);
      }
      return res.json({ success: true, alreadyReported: mix.already, entryId: team.id, relayRole: mix.role, athlete });
    }

    let { data: entry } = await supabase.from('roll_call_entries').select('id, status').eq('roll_call_id', rc.id).eq('profile_id', who.athleteId).maybeSingle();
    let relayRole: string | null = null;
    if (!entry) {
      // Accredited after the roll call opened: add them (same as "Refresh list") and look again
      const { data: reg } = await supabase.from('registrations').select('id').eq('profile_id', who.athleteId).eq('event_id', eventId).in('kind', ['regular', 'half_marathon']).maybeSingle();
      if (reg) {
        await supabase.rpc('open_roll_call', { p_event_id: eventId, p_stage: stage, p_official_id: req.user!.entityId });
        ({ data: entry } = await supabase.from('roll_call_entries').select('id, status').eq('roll_call_id', rc.id).eq('profile_id', who.athleteId).maybeSingle());
      }
    }
    if (!entry) {
      const { data: member } = await supabase
        .from('relay_members')
        .select('leg_order, is_reserve, relay_team_id, relay_teams!inner(event_id)')
        .eq('profile_id', who.athleteId)
        .eq('relay_teams.event_id', eventId)
        .maybeSingle();
      if (member) {
        relayRole = member.is_reserve ? 'Reserve' : `Leg ${member.leg_order}`;
        ({ data: entry } = await supabase.from('roll_call_entries').select('id, status').eq('roll_call_id', rc.id).eq('relay_team_id', member.relay_team_id).maybeSingle());
      }
    }
    if (!entry) {
      const { data: reserve } = await supabase.from('registrations').select('id').eq('profile_id', who.athleteId).eq('event_id', eventId).eq('kind', 'reserve').maybeSingle();
      const hint = reserve ? ' They are a reserve for this event: tap the absent athlete of their college and choose "Use reserve".' : '';
      return res.status(404).json({ error: `Not entered in this event.${hint}`, athlete });
    }
    if (entry.status === 'SCRATCH') {
      return res.status(409).json({ error: 'Marked scratched earlier. Change it in the list if this is wrong.', athlete });
    }
    const already = entry.status === 'REPORTED';
    if (!already) {
      const { error } = await supabase
        .from('roll_call_entries')
        .update({ status: 'REPORTED', reported_at: new Date().toISOString(), marked_by: req.user!.entityId, notes: relayRole ? `Checked in by ${relayRole} runner scan` : '' })
        .eq('id', entry.id);
      if (error) return sendDbError(res, error);
    }
    return res.json({ success: true, alreadyReported: already, entryId: entry.id, relayRole, athlete });
  } catch (err: any) {
    return sendError(res, err);
  }
});

/** POST /api/callroom/rollcalls/mark  { entryId, status: REPORTED | PENDING | SCRATCH } */
rollCallRouter.post('/mark', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const entryId = String(req.body?.entryId || '');
    const status = String(req.body?.status || '');
    if (!entryId || !['REPORTED', 'PENDING', 'SCRATCH'].includes(status)) return res.status(400).json({ error: 'entryId and a valid status are required.' });
    const { data: entry } = await supabase.from('roll_call_entries').select('id, relay_team_id, roll_calls(event_id, stage, status)').eq('id', entryId).maybeSingle();
    const rc: any = (entry as any)?.roll_calls;
    if (!entry || !rc) return res.status(404).json({ error: 'Entry not found on any roll call.' });
    assertEventScope(req.user!, rc.event_id);
    if (rc.status !== 'OPEN') return res.status(409).json({ error: 'The heats are already prepared. Ask the meet office to change an entry now.' });
    const { error } = await supabase
      .from('roll_call_entries')
      .update({ status, reported_at: status === 'REPORTED' ? new Date().toISOString() : null, marked_by: req.user!.entityId })
      .eq('id', entryId);
    if (error) return sendDbError(res, error);
    // Mixed relay: not present any more = its scanned runners are cleared (scan the 4 again)
    if (status !== 'REPORTED' && entry.relay_team_id && (await isMixedRelay(rc.event_id))) {
      await supabase.from('mixed_relay_runners').delete().eq('relay_team_id', entry.relay_team_id).eq('stage', rc.stage);
    }
    return res.json({ success: true });
  } catch (err: any) {
    return sendError(res, err);
  }
});

/** POST /api/callroom/rollcalls/reserve-swap  { entryId, reserveProfileId } */
rollCallRouter.post('/reserve-swap', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { entryId, reserveProfileId } = req.body || {};
    if (!entryId || !reserveProfileId) return res.status(400).json({ error: 'entryId and reserveProfileId are required.' });
    const { data: entry } = await supabase.from('roll_call_entries').select('roll_calls(event_id)').eq('id', entryId).maybeSingle();
    const eventId = (entry as any)?.roll_calls?.event_id;
    if (!eventId) return res.status(404).json({ error: 'Entry not found on any roll call.' });
    assertEventScope(req.user!, eventId);
    const { data, error } = await supabase.rpc('roll_call_reserve_swap', { p_entry_id: entryId, p_reserve_profile_id: reserveProfileId, p_official_id: req.user!.entityId });
    if (error) return sendDbError(res, error);
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return sendError(res, err);
  }
});

const intIn = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/**
 * POST /api/callroom/rollcalls/prepare  { eventId, stage, referee?: { heats, perHeat, fastest } }
 * referee (800m to 10000m only): the referee's number of heats and who goes to the final.
 * Draws the heats from the athletes who reported and sends them to the referee. Each athlete gets
 * a push with their heat and lane.
 */
rollCallRouter.post('/prepare', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const eventId = String(req.body?.eventId || '');
    const stage = String(req.body?.stage || 'HEATS');
    if (!eventId) return res.status(400).json({ error: 'eventId is required.' });
    assertEventScope(req.user!, eventId);
    const { data: event } = await supabase.from('events').select('name, code, category, max_lanes').eq('id', eventId).maybeSingle();
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    // 6-12-2026: the heats come from the photo finish start list, not from the call room.
    // 7-12-2026: the call room official closes the roll call by hand ("Close roll call"):
    // scanned = in their start-list lane, the rest DNS. Nothing closes automatically (migration 0079).
    if (event.category !== 'combined') {
      const { data, error } = await supabase.rpc('close_premade_heats', {
        p_event_id: eventId,
        p_stage: stage,
        p_official_id: req.user!.entityId,
        p_force: req.body?.force === true,
      });
      if (error) return sendDbError(res, error);
      const r = (data || {}) as any;
      if (!r.heats_closed) {
        return res.status(409).json({ error: r.skipped || 'No start-list heats to close for this round.', nobodyPresent: r.success === false });
      }
      invalidateCache('live');
      invalidateCache('schedule');
      notifyPedsRollCallClosed(eventId, stage);
      return res.json({ success: true, result: { reported: r.present, dns: r.dns, heats: r.heats_closed } });
    }

    const split = isRefereeSplitEvent(event.code);
    let plan: { referee_heats: number | null; q_per_heat: number | null; q_fastest: number | null } = { referee_heats: null, q_per_heat: null, q_fastest: null };
    if (req.body?.referee) {
      if (!split) return res.status(400).json({ error: 'The referee split applies to 800m to 10000m races only.' });
      const heats = intIn(req.body.referee.heats, 1, 20);
      const perHeat = intIn(req.body.referee.perHeat ?? 0, 0, 100);
      const fastest = intIn(req.body.referee.fastest ?? 0, 0, 100);
      if (heats == null || perHeat == null || fastest == null) return res.status(400).json({ error: 'Enter whole numbers: heats 1 to 20, qualifiers 0 to 100.' });
      if (heats > 1 && perHeat + fastest === 0) return res.status(400).json({ error: 'Say how many qualify for the final.' });
      plan = { referee_heats: heats, q_per_heat: heats > 1 ? perHeat : null, q_fastest: heats > 1 ? fastest : null };
    }
    if (split) {
      const { data: rc, error: rcErr } = await supabase.from('roll_calls').select('roll_call_entries(status)').eq('event_id', eventId).eq('stage', stage).maybeSingle();
      if (rcErr) return sendDbError(res, rcErr);
      const present = ((rc as any)?.roll_call_entries || []).filter((e: any) => e.status === 'REPORTED').length;
      const needed = Math.max(1, Math.ceil(present / MAX_PER_MASS_HEAT));
      if (plan.referee_heats != null && plan.referee_heats < needed) {
        return res.status(400).json({ error: `${present} are present: at least ${needed} heats are needed (at most ${MAX_PER_MASS_HEAT} in a heat).` });
      }
      // No split sent (an older app) but too many for one race: fill a final of 25, first 2 of each heat + fastest
      if (plan.referee_heats == null && needed > 1) {
        plan = { referee_heats: needed, q_per_heat: 2, q_fastest: Math.max(0, MAX_PER_MASS_HEAT - needed * 2) };
      }
      // Saved (or cleared) before the draw, which reads it from the roll call
      const { error: planErr } = await supabase.from('roll_calls').update(plan).eq('event_id', eventId).eq('stage', stage).eq('status', 'OPEN');
      if (planErr && plan.referee_heats != null) return sendDbError(res, planErr);
    }

    const { data, error } = await supabase.rpc('prepare_heats_from_roll_call', {
      p_event_id: eventId,
      p_stage: stage,
      p_num_lanes: event.max_lanes || 8,
      p_official_id: req.user!.entityId,
    });
    if (error) return sendDbError(res, error);

    invalidateCache('live');
    invalidateCache('schedule');
    // College PEDs: who did not report and is now DNS
    notifyPedsRollCallClosed(eventId, stage);

    // Tell each athlete their heat and lane (best effort)
    const heatIds: string[] = (data as any)?.heats_created || [];
    const field = event.category.startsWith('field') || event.category === 'combined';   // one group: an order, not a lane
    supabase
      .from('heat_athletes')
      .select('lane_number, profile_id, heats(heat_number), relay_teams(relay_members(profile_id))')
      .in('heat_id', heatIds)
      .then(({ data: rows }) => {
        for (const r of (rows || []) as any[]) {
          const ids = r.profile_id ? [r.profile_id] : (r.relay_teams?.relay_members || []).map((m: any) => m.profile_id);
          const heatNo = (Array.isArray(r.heats) ? r.heats[0] : r.heats)?.heat_number;
          const spot = field ? `order ${r.lane_number}` : split ? `start no. ${r.lane_number}` : `lane ${r.lane_number}`;
          const where = !field && heatIds.length > 1 ? `heat ${heatNo}, ${spot}` : spot;
          sendPushToProfiles(ids, {
            title: `📋 ${event.name}: ${where}`,
            body: 'The heats are drawn. Stay with the call room official — you go to the start from here.',
            data: { kind: 'heat_drawn', eventId },
          }).catch(() => {});
        }
      });

    return res.json({ success: true, result: data });
  } catch (err: any) {
    return sendError(res, err);
  }
});

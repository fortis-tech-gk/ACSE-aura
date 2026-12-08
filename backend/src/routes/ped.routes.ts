import { Router, Response } from 'express';
import { supabase } from '../config/supabase';
import { sendDbError, isTransientDbError } from '../utils/db-error';
import { authenticate, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { cacheResponse, invalidateCache } from '../middleware/cache';
import { fetchAll } from '../utils/fetch-all';
import { normalizeWebSubscription, sendPushToProfiles } from '../utils/push';
import { passwordFingerprint } from '../utils/passphrase';
import { getAppFeedback, saveAppFeedback } from '../utils/app-feedback';
import {
  buildUnits,
  heatTimes,
  toPedEntry,
  PED_ENTRY_SELECT,
  RESULT_SELECT,
  placeEntries,
  type PedEntry,
} from '../utils/ped-alerts';

/**
 * College PED in the AURA Athletes app. One login per college (role 'ped', collegeId in the
 * token); every request names the squad it works on with ?gender=men|women (or in the body).
 *
 *   GET  /api/ped/me                      college + its squads
 *   GET  /api/ped/entries?gender=         athletes, individual events (entries + reserves), relay teams, deadlines
 *   POST /api/ped/reserve-swap            { eventId, outProfileId?, reserveProfileId, giveUpEventId? }
 *                                         (no outProfileId: the reserve is ADDED while the college has < 2 in the event)
 *   POST /api/ped/relay-runners           { relayTeamId, runnerIds: [leg1, leg2, leg3, leg4] }
 *   GET  /api/ped/attendance?gender=      every heat with the squad's athletes: call room state per athlete
 *   GET  /api/ped/results?gender=         running + finished heats: the squad's marks and places
 *   GET  /api/ped/results/all             every running or finished heat of the meet, all colleges
 *   POST/DELETE /api/ped/push-token       register this phone for PED alerts
 *   GET/POST /api/ped/feedback            app feedback, one per college PED login (0090)
 *
 * Reserve swaps close at 22:00 IST the day before the event; relay runners stay open until 1 hour
 * before the relay's call room time (enforced in the database: ped_change_deadline, migrations
 * 0053 + 0076).
 */
export const pedRouter = Router();
pedRouter.use(authenticate);
pedRouter.use(requireRole(['ped']));

// The token stays valid only while the password it was issued with is still a squad password of
// the college: an admin password reset logs the PED out everywhere.
pedRouter.use(async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { data: squads } = await supabase.from('squads').select('passphrase_hash').eq('college_id', req.user!.collegeId!);
    const ok = !!req.user!.pwv && (squads || []).some((s: any) => s.passphrase_hash && passwordFingerprint(s.passphrase_hash) === req.user!.pwv);
    if (!ok) return res.status(401).json({ error: 'Your college password was changed. Please log in again.' });
    return next();
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const WITHDRAWN = 'WITHDrAWN';
const DONE = ['COMPLETED', 'OFFICIAL'];
/** Heats on the track / field now: the public results page shows them live */
const LIVE = ['ON_TRACK', 'IN_PROGRESS'];
const one = <T>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);

type Gender = 'men' | 'women';
function genderOf(v: unknown): Gender | null {
  const g = String(v || '').toLowerCase();
  return g === 'men' || g === 'women' ? g : null;
}

async function squadOf(collegeId: string, gender: Gender): Promise<{ id: string; gender: Gender } | null> {
  const { data } = await supabase.from('squads').select('id, gender').eq('college_id', collegeId).eq('gender', gender).maybeSingle();
  return (data as any) || null;
}

/** Same fallback as the call room reminders when a schedule item has no call room time */
const DEFAULT_CALL_ROOM_LEAD_MIN = 45;

/**
 * When PED changes close (null: not on the schedule yet). Mirrors ped_change_deadline() (0076):
 *  - individual events (reserve swaps): 22:00 IST the day before the event's first session
 *  - relays (runners / legs): 1 hour before the call room time of the relay's first round
 */
async function deadlines(eventIds: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>(eventIds.map((id) => [id, null]));
  if (!eventIds.length) return out;
  const { data } = await supabase
    .from('schedule_items')
    .select('event_id, scheduled_time, call_room_time, events ( category ), schedule_sessions ( session_date )')
    .in('event_id', eventIds);
  const firstDate = new Map<string, string>();
  const firstCallRoom = new Map<string, number>();
  const relays = new Set<string>();
  for (const r of (data || []) as any[]) {
    const date: string | undefined = (one(r.schedule_sessions as any) as any)?.session_date;
    if (!date) continue;
    if ((one(r.events as any) as any)?.category === 'relay') {
      relays.add(r.event_id);
      const t = (v: any) => (v ? String(v).slice(0, 8).padEnd(8, ':00') : null);
      const cr = t(r.call_room_time);
      const st = t(r.scheduled_time);
      let ms = cr ? new Date(`${date}T${cr}+05:30`).getTime() : NaN;
      if (isNaN(ms) && st) ms = new Date(`${date}T${st}+05:30`).getTime() - DEFAULT_CALL_ROOM_LEAD_MIN * 60000;
      if (!isNaN(ms) && (!firstCallRoom.has(r.event_id) || ms < firstCallRoom.get(r.event_id)!)) firstCallRoom.set(r.event_id, ms);
    }
    const cur = firstDate.get(r.event_id);
    if (!cur || date < cur) firstDate.set(r.event_id, date);
  }
  for (const [eventId, date] of firstDate) {
    if (relays.has(eventId)) {
      const ms = firstCallRoom.get(eventId);
      out.set(eventId, ms != null ? new Date(ms - 60 * 60000).toISOString() : null);
      continue;
    }
    const prev = new Date(`${date}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() - 1);
    out.set(eventId, `${prev.toISOString().slice(0, 10)}T22:00:00+05:30`);
  }
  // Meet office override (0082): a later, still-future open_until reopens the event
  const { data: ov } = await supabase.from('ped_deadline_overrides').select('event_id, open_until').in('event_id', eventIds);
  const nowMs = Date.now();
  for (const o of (ov || []) as any[]) {
    const until = new Date(o.open_until).getTime();
    if (isNaN(until) || until <= nowMs) continue;
    const cur = out.get(o.event_id);
    if (!cur || until > new Date(cur).getTime()) out.set(o.event_id, new Date(until).toISOString());
  }
  return out;
}

/** Events in which a heat has already left SCHEDULED (call room opened or later) */
async function startedEvents(eventIds: string[]): Promise<Set<string>> {
  if (!eventIds.length) return new Set();
  const { data } = await supabase.from('heats').select('event_id, status').in('event_id', eventIds).not('status', 'in', '(SCHEDULED,DELAYED)');
  return new Set((data || []).map((h: any) => h.event_id));
}

function dbError(res: Response, error: any) {
  const msg = String(error?.message || 'Could not save the change.');
  if (error?.hint === 'GIVE_UP_REQUIRED') return res.status(409).json({ error: msg, code: 'GIVE_UP_REQUIRED' });
  if (error?.hint === 'OUT_REQUIRED') return res.status(409).json({ error: msg, code: 'OUT_REQUIRED' });
  // Connection / timeout problems are "try again" (503), not a refused change
  if (isTransientDbError(error)) return sendDbError(res, error);
  return res.status(400).json({ error: msg });
}

/**
 * GET /api/ped/me
 */
pedRouter.get('/me', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const collegeId = req.user!.collegeId!;
    const [{ data: college }, { data: squads }] = await Promise.all([
      supabase.from('colleges').select('id, name, code').eq('id', collegeId).maybeSingle(),
      supabase.from('squads').select('id, gender, ped_name').eq('college_id', collegeId),
    ]);
    if (!college) return res.status(404).json({ error: 'College not found.' });
    return res.json({ college, squads: squads || [], serverTime: new Date().toISOString() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/ped/entries?gender=men
 */
pedRouter.get('/entries', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const collegeId = req.user!.collegeId!;
    const gender = genderOf(req.query.gender);
    if (!gender) return res.status(400).json({ error: 'Choose Men or Women.' });
    const squad = await squadOf(collegeId, gender);
    if (!squad) return res.json({ athletes: [], events: [], relays: [], serverTime: new Date().toISOString() });

    const { data: athletes } = await supabase
      .from('profiles')
      .select('id, sslc_name, bid_number, accreditation_status, registrations ( event_id, kind, events ( id, name, code, category ) )')
      .eq('squad_id', squad.id)
      .neq('accreditation_status', WITHDRAWN)
      .order('sslc_name');

    type Ath = { id: string; name: string; bib: number | null; accredited: boolean; regulars: { id: string; name: string }[]; reserve: { id: string; name: string } | null };
    const aths: Ath[] = (athletes || []).map((a: any) => {
      const regs = (a.registrations || []) as any[];
      const regulars = regs.filter((r) => r.kind === 'regular' && r.events).map((r) => ({ id: r.events.id, name: r.events.name }));
      const res = regs.find((r) => r.kind === 'reserve' && r.events);
      return { id: a.id, name: a.sslc_name, bib: a.bid_number ?? null, accredited: a.accreditation_status === 'ACCREDITED', regulars, reserve: res ? { id: res.events.id, name: res.events.name } : null };
    });

    // Individual events: the squad's entries and reserves
    const eventMap = new Map<string, { id: string; name: string; code: string; entries: Ath[]; reserves: Ath[] }>();
    for (const a of athletes || []) {
      for (const r of ((a as any).registrations || []) as any[]) {
        if (!r.events || (r.kind !== 'regular' && r.kind !== 'reserve')) continue;
        const ev = eventMap.get(r.events.id) || { id: r.events.id, name: r.events.name, code: r.events.code, entries: [], reserves: [] };
        const ath = aths.find((x) => x.id === (a as any).id)!;
        (r.kind === 'regular' ? ev.entries : ev.reserves).push(ath);
        eventMap.set(r.events.id, ev);
      }
    }

    // Relay teams: the squad's own (divisional) + the college's mixed team
    const { data: teams } = await supabase
      .from('relay_teams')
      .select('id, squad_id, events ( id, name, code ), squads!inner ( college_id ), relay_members ( profile_id, leg_order, is_reserve, profiles ( sslc_name, bid_number, accreditation_status, squads ( gender ) ) )')
      .eq('squads.college_id', collegeId);
    const relays = ((teams || []) as any[])
      .map((t) => {
        const ev = one(t.events) as any;
        const isMixed = String(ev?.code || '').toUpperCase() === '4X400M-MIX';
        return { t, ev, isMixed };
      })
      .filter(({ t, isMixed }) => isMixed || t.squad_id === squad.id);

    const eventIds = [...eventMap.keys(), ...relays.map((r) => r.ev?.id).filter(Boolean)];
    const [dl, started] = await Promise.all([deadlines(eventIds), startedEvents(eventIds)]);
    const now = Date.now();
    const isOpen = (eventId: string) => {
      const d = dl.get(eventId);
      return !started.has(eventId) && (!d || now <= new Date(d).getTime());
    };

    const events = [...eventMap.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => ({
        id: e.id,
        name: e.name,
        code: e.code,
        deadline: dl.get(e.id) || null,
        open: isOpen(e.id),
        entries: e.entries.map((a) => ({ id: a.id, name: a.name, bib: a.bib })),
        reserves: e.reserves.map((a) => ({
          id: a.id,
          name: a.name,
          bib: a.bib,
          // The roll call lists accredited athletes only: a reserve swapped in must be accredited in time
          accredited: a.accredited,
          // The events this reserve could give up (if they already have 2)
          regulars: a.regulars.map((r) => ({ ...r, open: isOpen(r.id) })),
        })),
      }));

    return res.json({
      squad,
      athletes: aths,
      events,
      relays: relays
        .sort((a, b) => String(a.ev?.name).localeCompare(String(b.ev?.name)))
        .map(({ t, ev, isMixed }) => ({
          teamId: t.id,
          eventId: ev?.id,
          eventName: ev?.name,
          isMixed,
          deadline: dl.get(ev?.id) || null,
          open: isOpen(ev?.id),
          members: ((t.relay_members || []) as any[])
            .map((m) => {
              const p = one(m.profiles as any) as any;
              return {
                id: m.profile_id,
                name: p?.sslc_name || '',
                bib: p?.bid_number ?? null,
                gender: (one(p?.squads as any) as any)?.gender || null,
                withdrawn: p?.accreditation_status === WITHDRAWN,
                leg: m.leg_order ?? null,
                isReserve: !!m.is_reserve,
              };
            })
            .sort((a, b) => (a.leg ?? 9) - (b.leg ?? 9) || a.name.localeCompare(b.name)),
        })),
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ped/reserve-swap  { eventId, outProfileId?, reserveProfileId, giveUpEventId? }
 * No outProfileId: the reserve is added as an extra entry (allowed while the college has fewer
 * than 2 athletes in the event). The reserve always gives up one of their own events (0074).
 */
pedRouter.post('/reserve-swap', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { eventId, outProfileId, reserveProfileId, giveUpEventId } = req.body || {};
    if (!eventId || !reserveProfileId) {
      return res.status(400).json({ error: 'Choose the event and the reserve coming in.' });
    }
    const { data, error } = await supabase.rpc('ped_swap_reserve', {
      p_college_id: req.user!.collegeId,
      p_event_id: eventId,
      p_out_profile_id: outProfileId || null,
      p_reserve_profile_id: reserveProfileId,
      p_give_up_event_id: giveUpEventId || null,
    });
    if (error) return dbError(res, error);
    invalidateCache('schedule');
    invalidateCache('live');
    // Both athletes' apps refetch their events and reschedule call room reminders
    const r: any = data || {};
    sendPushToProfiles([reserveProfileId], {
      title: `✅ You are in: ${r.event}`,
      body: `Your college PED entered you in ${r.event}${r.out ? ` in place of ${r.out}` : ''}.${r.gaveUp ? ` You no longer run ${r.gaveUp}.` : ''} Check your events in the app.`,
      data: { kind: 'schedule-changed' },
    }).catch(() => {});
    if (outProfileId) {
      sendPushToProfiles([outProfileId], {
        title: `Removed from ${r.event}`,
        body: `Your college PED replaced you in ${r.event} with ${r.in}.`,
        data: { kind: 'schedule-changed' },
      }).catch(() => {});
    }
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ped/relay-runners  { relayTeamId, runnerIds: [leg1, leg2, leg3, leg4] }
 */
pedRouter.post('/relay-runners', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { relayTeamId, runnerIds } = req.body || {};
    if (!relayTeamId || !Array.isArray(runnerIds) || runnerIds.length !== 4 || runnerIds.some((x: unknown) => typeof x !== 'string')) {
      return res.status(400).json({ error: 'Choose exactly 4 runners, in leg order.' });
    }
    const { data, error } = await supabase.rpc('ped_set_relay_runners', {
      p_college_id: req.user!.collegeId,
      p_relay_team_id: relayTeamId,
      p_runner_ids: runnerIds,
    });
    if (error) return dbError(res, error);
    invalidateCache('schedule');
    invalidateCache('live');
    // Every member of the team learns their leg (or that they are a reserve)
    const evName = (data as any)?.event || 'Relay';
    supabase
      .from('relay_members')
      .select('profile_id, leg_order, is_reserve')
      .eq('relay_team_id', relayTeamId)
      .then(({ data: members }) => {
        for (const m of (members || []) as any[]) {
          sendPushToProfiles([m.profile_id], {
            title: `${evName}: ${m.is_reserve ? 'you are a reserve' : `you run leg ${m.leg_order}`}`,
            body: 'Your college PED set the relay line-up.',
            data: { kind: 'schedule-changed' },
          }).catch(() => {});
        }
      });
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** The squad's heat entries (individual + relay teams, incl. the college's mixed relay team) */
async function squadHeatEntries(collegeId: string, squadId: string): Promise<any[]> {
  const [{ data: profiles }, { data: teams }] = await Promise.all([
    supabase.from('profiles').select('id').eq('squad_id', squadId),
    supabase.from('relay_teams').select('id, squad_id, events ( code ), squads!inner ( college_id )').eq('squads.college_id', collegeId),
  ]);
  const profileIds = (profiles || []).map((p: any) => p.id);
  const teamIds = ((teams || []) as any[])
    .filter((t) => t.squad_id === squadId || String((one(t.events) as any)?.code || '').toUpperCase() === '4X400M-MIX')
    .map((t) => t.id);

  const heatSelect = `${PED_ENTRY_SELECT.trim()},
    heats ( id, stage, heat_number, status, events ( id, name, code, category ), schedule_items ( scheduled_time, call_room_time, schedule_sessions ( session_date, session_name ) ) )`;
  const chunks: string[][] = [];
  for (let i = 0; i < profileIds.length; i += 150) chunks.push(profileIds.slice(i, i + 150));
  const results = await Promise.all([
    ...chunks.map((ids) => fetchAll<any>((from, to) => supabase.from('heat_athletes').select(heatSelect).in('profile_id', ids).order('id').range(from, to))),
    teamIds.length ? fetchAll<any>((from, to) => supabase.from('heat_athletes').select(heatSelect).in('relay_team_id', teamIds).order('id').range(from, to)) : Promise.resolve([] as any[]),
  ]);
  return results.flat();
}

type HeatView = {
  heatId: string;
  eventId: string;
  eventName: string;
  category: string;
  stage: string;
  heatNumber: number | null;
  status: string;
  startAt: string | null;
  callRoomAt: string | null;
  callRoomEstimated: boolean;
  sessionName: string | null;
  entries: (PedEntry & { mark?: string | null; place?: number | null; resultStatus?: string | null })[];
};

function groupByHeat(rows: any[]): HeatView[] {
  const byHeat = new Map<string, HeatView>();
  for (const r of rows) {
    const h = one(r.heats) as any;
    if (!h) continue;
    const ev = one(h.events) as any;
    let v = byHeat.get(h.id);
    if (!v) {
      const t = heatTimes(h.schedule_items);
      const si = one(h.schedule_items) as any;
      v = {
        heatId: h.id,
        eventId: ev?.id,
        eventName: ev?.name || 'Event',
        category: ev?.category || '',
        stage: h.stage,
        heatNumber: h.heat_number ?? null,
        status: h.status,
        ...t,
        sessionName: (one(si?.schedule_sessions) as any)?.session_name || null,
        entries: [],
      };
      byHeat.set(h.id, v);
    }
    if (!v.entries.some((e) => e.heatAthleteId === r.id)) v.entries.push(toPedEntry(r, v.eventName));
  }
  const list = [...byHeat.values()];
  for (const v of list) v.entries.sort((a, b) => (a.lane ?? 99) - (b.lane ?? 99));
  return list.sort((a, b) => String(a.callRoomAt || a.startAt || '9').localeCompare(String(b.callRoomAt || b.startAt || '9')));
}

/**
 * GET /api/ped/attendance?gender=men
 * One card per heat, or per first-round roll call (or, before it opens, the registered entrants),
 * with each athlete's call room state. See buildUnits() in utils/ped-alerts.ts.
 */
pedRouter.get('/attendance', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const collegeId = req.user!.collegeId!;
    const gender = genderOf(req.query.gender);
    if (!gender) return res.status(400).json({ error: 'Choose Men or Women.' });
    const squad = await squadOf(collegeId, gender);
    if (!squad) return res.json({ units: [], serverTime: new Date().toISOString() });

    // Every event the squad is in: own entries (incl. reserves — a reserve may be brought in at the
    // call room), its relay teams and the college's mixed relay team
    const { data: profiles } = await supabase.from('profiles').select('id, registrations ( event_id )').eq('squad_id', squad.id);
    const eventIds = new Set<string>();
    for (const p of (profiles || []) as any[]) for (const r of p.registrations || []) eventIds.add(r.event_id);
    const { data: teams } = await supabase.from('relay_teams').select('event_id, squads!inner ( college_id )').eq('squads.college_id', collegeId);
    for (const t of (teams || []) as any[]) eventIds.add(t.event_id);

    const units = await buildUnits([...eventIds], { collegeId, gender });
    return res.json({ units, serverTime: new Date().toISOString() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/ped/results?gender=men
 */
pedRouter.get('/results', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const collegeId = req.user!.collegeId!;
    const gender = genderOf(req.query.gender);
    if (!gender) return res.status(400).json({ error: 'Choose Men or Women.' });
    const squad = await squadOf(collegeId, gender);
    if (!squad) return res.json({ heats: [], serverTime: new Date().toISOString() });

    const heats = groupByHeat(await squadHeatEntries(collegeId, squad.id)).filter((h) => DONE.includes(h.status) || LIVE.includes(h.status));
    if (heats.length) {
      const all = await fetchAll<any>((from, to) => supabase.from('heat_athletes').select(RESULT_SELECT).in('heat_id', heats.map((h) => h.heatId)).order('id').range(from, to));
      for (const h of heats) {
        const marks = placeEntries(all.filter((r) => r.heat_id === h.heatId), h.category);
        for (const e of h.entries) {
          const m = marks.get(e.heatAthleteId);
          e.mark = m?.mark ?? null;
          e.place = m?.place ?? null;
          e.resultStatus = m?.status ?? null;
        }
      }
    }
    heats.reverse(); // latest first
    // Running now first
    const out = heats.map((h) => ({ ...h, live: LIVE.includes(h.status) })).sort((a, b) => Number(b.live) - Number(a.live));
    return res.json({ heats: out, serverTime: new Date().toISOString() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/ped/results/all
 * Every heat of the meet that is running or finished (all colleges): marks and places so far,
 * live ones first, then latest first — the same heats as the public results page. The same for
 * every PED, so it is cached for 15 s.
 */
pedRouter.get('/results/all', cacheResponse(15), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const heatSelect = `id, stage, heat_number, status, events ( id, name, code, gender, category ),
      schedule_items ( scheduled_time, call_room_time, schedule_sessions ( session_date, session_name ) )`;
    const [heatRows, { data: colleges }] = await Promise.all([
      fetchAll<any>((from, to) => supabase.from('heats').select(heatSelect).in('status', [...LIVE, ...DONE]).order('id').range(from, to)),
      supabase.from('colleges').select('id, code'),
    ]);
    const code = new Map(((colleges || []) as any[]).map((c) => [c.id, c.code]));
    const heatIds = heatRows.map((h) => h.id);

    const entryRows: any[] = [];
    const resultRows: any[] = [];
    for (let i = 0; i < heatIds.length; i += 100) {
      const ids = heatIds.slice(i, i + 100);
      const [e, r] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from('heat_athletes').select(PED_ENTRY_SELECT).in('heat_id', ids).order('id').range(from, to)),
        fetchAll<any>((from, to) => supabase.from('heat_athletes').select(RESULT_SELECT).in('heat_id', ids).order('id').range(from, to)),
      ]);
      entryRows.push(...e);
      resultRows.push(...r);
    }
    const entriesByHeat = new Map<string, any[]>();
    for (const r of entryRows) entriesByHeat.set(r.heat_id, [...(entriesByHeat.get(r.heat_id) || []), r]);
    const resultsByHeat = new Map<string, any[]>();
    for (const r of resultRows) resultsByHeat.set(r.heat_id, [...(resultsByHeat.get(r.heat_id) || []), r]);

    const heats = heatRows.map((h) => {
      const ev = one(h.events) as any;
      const category: string = ev?.category || '';
      const isMixed = String(ev?.code || '').toUpperCase() === '4X400M-MIX';
      const marks = placeEntries(resultsByHeat.get(h.id) || [], category);
      const entries = (entriesByHeat.get(h.id) || []).map((r) => {
        const e = toPedEntry(r, ev?.name || 'Relay', isMixed);
        const m = marks.get(e.heatAthleteId);
        return { ...e, collegeCode: (e.collegeId && code.get(e.collegeId)) || null, mark: m?.mark ?? null, place: m?.place ?? null, resultStatus: m?.status ?? null };
      });
      entries.sort((a, b) => (a.place ?? 999) - (b.place ?? 999) || (a.lane ?? 99) - (b.lane ?? 99));
      return {
        heatId: h.id,
        eventId: ev?.id,
        eventName: ev?.name || 'Event',
        eventGender: ev?.gender || null,
        category,
        stage: h.stage,
        heatNumber: h.heat_number ?? null,
        status: h.status,
        live: LIVE.includes(h.status),
        ...heatTimes(h.schedule_items),
        entries,
      };
    });
    // Running now first, then latest first
    heats.sort((a, b) => Number(b.live) - Number(a.live) || String(b.startAt || '').localeCompare(String(a.startAt || '')) || (b.heatNumber ?? 0) - (a.heatNumber ?? 0));
    return res.json({ heats, serverTime: new Date().toISOString() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET / POST /api/ped/feedback — ACS AURA x Fortis app feedback (migration 0090), one per college
 */
pedRouter.get('/feedback', (req: AuthenticatedRequest, res: Response) => getAppFeedback(res, 'PED', req.user!.collegeId!));
pedRouter.post('/feedback', (req: AuthenticatedRequest, res: Response) =>
  saveAppFeedback(res, 'PED', { collegeId: req.user!.collegeId! }, req.body)
);

/**
 * POST /api/ped/push-token  { token, platform }
 */
pedRouter.post('/push-token', async (req: AuthenticatedRequest, res: Response) => {
  // Website (/athlete): a browser PushSubscription, stored as JSON with platform NULL
  const web = req.body?.platform === 'web';
  const token = web ? normalizeWebSubscription(req.body?.token) || '' : String(req.body?.token || '').trim();
  const platform = web ? null : req.body?.platform === 'ios' ? 'ios' : 'android';
  if (web ? !token : !/^Expo(nent)?PushToken\[[^\]]{10,}\]$/.test(token)) {
    return res.status(400).json({ error: 'Invalid push token.' });
  }
  const { error } = await supabase.from('device_push_tokens').upsert(
    {
      expo_push_token: token,
      app: 'athletes',
      profile_id: null,
      staff_id: null,
      college_id: req.user!.collegeId,
      platform,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'expo_push_token' }
  );
  if (error) return res.status(500).json({ error: error.message });
  return res.json({ success: true });
});

/**
 * DELETE /api/ped/push-token  { token }
 */
pedRouter.delete('/push-token', async (req: AuthenticatedRequest, res: Response) => {
  const raw = req.body?.token;
  const isWeb = (!!raw && typeof raw === 'object') || String(raw || '').trim().startsWith('{');
  const token = isWeb ? normalizeWebSubscription(raw) || '' : String(raw || '').trim();
  if (token) {
    await supabase.from('device_push_tokens').delete().eq('expo_push_token', token).eq('college_id', req.user!.collegeId!);
  }
  return res.json({ success: true });
});

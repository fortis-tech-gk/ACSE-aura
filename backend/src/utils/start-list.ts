import { supabase } from '../config/supabase';
import { invalidateCache } from '../middleware/cache';
import { istIso, notifyPedsRollCallClosed } from './ped-alerts';

/**
 * First-round heats from the photo finish start list (heats.premade, migration 0077).
 * Run every minute with the PED alert tick:
 *   - from the call room time: the event roll call is opened (if nobody opened it) and refreshed,
 *     so athletes accredited this morning are on it too;
 *   - at the start time: close_premade_heats() — present on the roll call = in their lane,
 *     everyone else DNS — and the heats go to the referee.
 */
const DEFAULT_CALL_ROOM_LEAD_MIN = 45;
const STAGE_RANK: Record<string, number> = { QUALIFYING: 1, HEATS: 1, SEMI_FINAL: 2, FINAL: 3 };
const warned = new Set<string>();

export async function runStartListTick(nowMs = Date.now()): Promise<{ opened: number; closed: number }> {
  const { data: waiting, error } = await supabase.from('heats').select('event_id, stage').eq('premade', true).in('status', ['SCHEDULED', 'CALL_ROOM']);
  if (error || !waiting?.length) return { opened: 0, closed: 0 };
  const rounds = new Map<string, { eventId: string; stage: string }>();
  for (const h of waiting as any[]) rounds.set(`${h.event_id}|${h.stage}`, { eventId: h.event_id, stage: h.stage });
  const eventIds = [...new Set([...rounds.values()].map((r) => r.eventId))];

  const [{ data: items }, { data: rollCalls }] = await Promise.all([
    supabase.from('schedule_items').select('event_id, stage, scheduled_time, call_room_time, schedule_sessions(session_date)').in('event_id', eventIds),
    supabase.from('roll_calls').select('event_id, stage, status').in('event_id', eventIds),
  ]);

  let opened = 0;
  let closed = 0;
  for (const { eventId, stage } of rounds.values()) {
    // The round's start = its earliest schedule item
    let startAt: string | null = null;
    let callRoomAt: string | null = null;
    for (const i of (items || []) as any[]) {
      if (i.event_id !== eventId || i.stage !== stage) continue;
      const date = (Array.isArray(i.schedule_sessions) ? i.schedule_sessions[0] : i.schedule_sessions)?.session_date;
      const s = istIso(date, i.scheduled_time);
      if (s && (!startAt || s < startAt)) {
        startAt = s;
        callRoomAt = istIso(date, i.call_room_time) || new Date(new Date(s).getTime() - DEFAULT_CALL_ROOM_LEAD_MIN * 60000).toISOString();
      }
    }
    if (!startAt || !callRoomAt || !(stage in STAGE_RANK)) continue;
    const rc = ((rollCalls || []) as any[]).find((r) => r.event_id === eventId && r.stage === stage);
    const key = `${eventId}|${stage}`;

    if (nowMs >= new Date(startAt).getTime()) {
      const { data, error: closeErr } = await supabase.rpc('close_premade_heats', { p_event_id: eventId, p_stage: stage, p_official_id: null, p_force: false });
      if (closeErr) {
        console.warn('Start-list close failed:', key, closeErr.message);
        continue;
      }
      if ((data as any)?.heats_closed > 0) {
        closed += 1;
        console.log('Start-list heats closed at the start time:', key, JSON.stringify(data));
        invalidateCache('live');
        invalidateCache('schedule');
        notifyPedsRollCallClosed(eventId, stage);
      } else if ((data as any)?.success === false && !warned.has(key)) {
        warned.add(key);
        console.warn('Start-list heats NOT closed:', key, (data as any)?.skipped);
      }
      continue;
    }

    if (nowMs >= new Date(callRoomAt).getTime() && (!rc || rc.status === 'OPEN')) {
      const { error: openErr } = await supabase.rpc('open_roll_call', { p_event_id: eventId, p_stage: stage, p_official_id: null });
      if (openErr) console.warn('Start-list roll call open failed:', key, openErr.message);
      else if (!rc) opened += 1;
    }
  }
  return { opened, closed };
}

import { Router, Response } from 'express';
import { supabase } from '../config/supabase';
import { assertCanWriteEntry, assertHeatScope, finalizeHeat, ProgressionError } from '../utils/progression';
import { authenticate, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { sendDbError } from '../utils/db-error';
import { recordsForEvent } from '../utils/records';

export const fieldRouter = Router();

/**
 * Trials of a throw / jump flight: 6 in a straight final (best 8 after 3), but only 3 in the HEATS of
 * everyone and in the fresh FINAL of the best 8 that follows it (30-11-2026).
 */
async function maxFieldRounds(heatId: string): Promise<number> {
  const { data: h } = await supabase.from('heats').select('event_id, stage').eq('id', heatId).maybeSingle();
  if (!h) return 6;
  if (h.stage === 'HEATS') return 3;
  if (h.stage !== 'FINAL') return 6;
  const { count } = await supabase.from('heats').select('id', { count: 'exact', head: true }).eq('event_id', h.event_id).eq('stage', 'HEATS');
  return (count || 0) > 0 ? 3 : 6;
}

fieldRouter.use(authenticate);
fieldRouter.use(requireRole(['meet_admin', 'referee']));

async function heatIdOfEntry(heatAthleteId: string): Promise<string> {
  const { data } = await supabase.from('heat_athletes').select('heat_id').eq('id', heatAthleteId).maybeSingle();
  return data?.heat_id || '';
}

/**
 * GET /api/field/heats/:heatId
 * Fetches field flight athletes and all recorded attempts
 */
fieldRouter.get('/heats/:heatId', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { heatId } = req.params;
    try { await assertHeatScope(req.user!, heatId); } catch (e: any) { return res.status(e instanceof ProgressionError ? e.status : 500).json({ error: e.message }); }

    const { data: heat, error: heatErr } = await supabase
      .from('heats')
      .select('id, heat_number, stage, status, events(id, name, code, gender, category, measurement_unit)')
      .eq('id', heatId)
      .single();

    if (heatErr) return sendDbError(res, heatErr);

    const isVertical = (heat.events as any)?.category === 'field_vertical_jump';

    let athletesQuery = supabase
      .from('heat_athletes')
      .select(`
        id,
        lane_number,
        call_room_reported,
        profiles(id, sslc_name, usn, bid_number, squads(colleges(name, code))),
        call_room_inspections(reported_status),
        ${isVertical ? 'vertical_jump_attempts(*)' : 'field_attempts(*)'}
      `)
      .eq('heat_id', heatId)
      .order('lane_number', { ascending: true });

    const { data: athletes, error: athErr } = await athletesQuery;
    if (athErr) return sendDbError(res, athErr);

    const evF: any = Array.isArray((heat as any).events) ? (heat as any).events[0] : (heat as any).events;
    return res.json({
      heat: { ...(heat as any), records: await recordsForEvent(evF?.code, evF?.category) },
      isVertical,
      maxRounds: isVertical ? undefined : await maxFieldRounds(heatId),
      athletes: athletes || [],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/field/attempt
 * Record a horizontal jump / throw attempt (Rounds 1–6)
 */
fieldRouter.post('/attempt', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      heatAthleteId,
      roundNumber,
      attemptType, // 'VALID', 'FOUL', 'PASS'
      markMeters,
      windReading,
    } = req.body;
    if (heatAthleteId) {
      try {
        await assertCanWriteEntry(req.user!, String(heatAthleteId));
      } catch (e: any) {
        return res.status(e instanceof ProgressionError ? e.status : 500).json({ error: e.message });
      }
    }

    if (!heatAthleteId || !roundNumber || !attemptType) {
      return res.status(400).json({
        error: 'heatAthleteId, roundNumber, and attemptType are required.',
      });
    }
    const maxRounds = await maxFieldRounds(String(req.body.heatId || '') || (await heatIdOfEntry(String(heatAthleteId))));
    if (parseInt(roundNumber, 10) > maxRounds) {
      return res.status(400).json({ error: `This flight has only ${maxRounds} trials.` });
    }
    if (attemptType === 'VALID') {
      const m = Number(markMeters);
      if (!Number.isFinite(m) || m <= 0) {
        return res.status(400).json({ error: 'Enter the measured mark in metres (more than 0), or record a foul.' });
      }
    }

    const { data, error } = await supabase.rpc('submit_field_attempt', {
      p_heat_athlete_id: heatAthleteId,
      p_round_number: parseInt(roundNumber, 10),
      p_attempt_type: attemptType,
      p_mark_meters: markMeters ? parseFloat(markMeters) : null,
      p_wind: windReading ? parseFloat(windReading) : null,
      p_official_id: req.user!.entityId,
    });

    if (error) return sendDbError(res, error);
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/field/vertical-attempt
 * Record a vertical jump attempt for High Jump / Pole Vault ('O', 'X', '-')
 */
fieldRouter.post('/vertical-attempt', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      heatAthleteId,
      barHeight,
      attemptNumber,
      result, // 'O', 'X', '-'
    } = req.body;
    if (heatAthleteId) {
      try {
        await assertCanWriteEntry(req.user!, String(heatAthleteId));
      } catch (e: any) {
        return res.status(e instanceof ProgressionError ? e.status : 500).json({ error: e.message });
      }
    }

    if (!heatAthleteId || !barHeight || !attemptNumber || !result) {
      return res.status(400).json({
        error: 'heatAthleteId, barHeight, attemptNumber, and result are required.',
      });
    }

    const { data, error } = await supabase.rpc('submit_vertical_jump_attempt', {
      p_heat_athlete_id: heatAthleteId,
      p_bar_height: parseFloat(barHeight),
      p_attempt_number: parseInt(attemptNumber, 10),
      p_result: result,
      p_official_id: req.user!.entityId,
    });

    if (error) return sendDbError(res, error);
    return res.json({ success: true, result: data });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/field/standings/:heatId
 * Returns computed standings with Rule TR 26.8 countback tie-breakers
 */
fieldRouter.get('/standings/:heatId', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { heatId } = req.params;
    try { await assertHeatScope(req.user!, heatId); } catch (e: any) { return res.status(e instanceof ProgressionError ? e.status : 500).json({ error: e.message }); }

    const { data, error } = await supabase.rpc('compute_field_standings', {
      p_heat_id: heatId,
    });

    if (error) return sendDbError(res, error);
    // An athlete with no valid mark (all fouls / passes) is NM and takes no place (audit 26 Nov L14)
    const out: any = data;
    if (out && Array.isArray(out.standings)) {
      out.standings = out.standings.map((r: any) => (r?.best_mark == null ? { ...r, rank: null, nm: true } : r));
    }
    return res.json(out);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/field/finalize
 * Finalize field flight, mark heat COMPLETED, and award points if FINAL stage
 */
fieldRouter.post('/finalize', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const heatId = String(req.body?.heatId || '');
    if (!heatId) return res.status(400).json({ error: 'heatId is required.' });
    // Event and stage come from the database; a different one in the request is refused (audit #6)
    return res.json(await finalizeHeat(heatId, req.user!, { eventId: req.body?.eventId, stage: req.body?.stage }));
  } catch (err: any) {
    return res.status(err instanceof ProgressionError ? err.status : 500).json({ error: err.message });
  }
});

import { Router, Response } from 'express';
import { supabase } from '../config/supabase';
import { getChampionshipStandings } from '../utils/standings-cache';
import { cacheResponse } from '../middleware/cache';
import { sendDbError } from '../utils/db-error';
import { bestOf } from '../utils/result-marks';

export const leaderboardRouter = Router();

/**
 * GET /api/leaderboard/standings
 * Public: Returns Men's, Women's, and Combined Overall championship standings with medal counts
 */
leaderboardRouter.get('/standings', cacheResponse(10), async (_req, res: Response) => {
  try {
    let data: any;
    try {
      data = await getChampionshipStandings();
    } catch (e: any) {
      return sendDbError(res, e);
    }
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/leaderboard/college/:collegeId
 * Public: Detailed points and medals breakdown for a college
 */
leaderboardRouter.get('/college/:collegeId', cacheResponse(15), async (req, res: Response) => {
  try {
    const { collegeId } = req.params;

    const { data: college, error: colErr } = await supabase
      .from('colleges')
      .select('id, name, code, district')
      .eq('id', collegeId)
      .single();

    if (colErr) return sendDbError(res, colErr);

    const { data: points, error: ptsErr } = await supabase
      .from('team_points')
      .select(`
        id,
        place,
        points,
        events(name, code, gender, category),
        profiles(sslc_name, usn, bid_number),
        squads(gender)
      `)
      .eq('college_id', collegeId)
      .order('place', { ascending: true });

    if (ptsErr) return sendDbError(res, ptsErr);

    let items: any[] = [];
    try {
      items = await medalItems(collegeId);
    } catch (e: any) {
      return sendDbError(res, e);
    }

    // Stored points are the college points (0048): individual 5-3-1, combined events and relays
    // 10-6-2 (ties share); the mixed relay's 10-6-2 counts for Overall only.
    // Half Marathon does not count for the college championships (0092, 9 Dec 2026).
    const isHalfMarathon = (p: any) => ['HM-M', 'HM-W'].includes(String(p.events?.code || '').toUpperCase());
    const collegePts = (p: any) => (isHalfMarathon(p) ? 0 : Number(p.points) || 0);
    const totalPoints = (points || []).reduce((acc, p) => acc + collegePts(p), 0);
    const golds = (points || []).filter((p) => p.place === 1).length;
    const silvers = (points || []).filter((p) => p.place === 2).length;
    const bronzes = (points || []).filter((p) => p.place === 3).length;

    return res.json({
      college,
      totalPoints,
      medals: { golds, silvers, bronzes },
      pointsBreakdown: points || [],
      // One row per medal with its mark, for the college drawer on the Standings screen
      items,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * A college's medals (team_points, places 1-3) with the winning mark of each:
 * event, place, points, athlete (or relay team + its runners) and the mark from the final.
 */
async function medalItems(collegeId: string): Promise<any[]> {
  const { data: rows, error } = await supabase
    .from('team_points')
    .select('event_id, heat_id, place, points, profile_id, relay_team_id, events ( name, code, gender, category ), profiles ( sslc_name, bid_number ), squads ( gender )')
    .eq('college_id', collegeId);
  if (error) throw error;
  if (!rows?.length) return [];

  const heatIds = Array.from(new Set(rows.map((r: any) => r.heat_id)));
  const teamIds = rows.map((r: any) => r.relay_team_id).filter(Boolean);
  const combinedEventIds = Array.from(new Set(rows.filter((r: any) => r.events?.category === 'combined').map((r: any) => r.event_id)));

  const [entriesRes, runnersRes, combined] = await Promise.all([
    supabase
      .from('heat_athletes')
      .select('heat_id, profile_id, relay_team_id, track_results ( time_seconds, status ), field_attempts ( attempt_type, mark_meters ), vertical_jump_attempts ( bar_height_meters, attempt_number, result )')
      .in('heat_id', heatIds),
    teamIds.length
      ? supabase.from('relay_members').select('relay_team_id, leg_order, is_reserve, profiles ( sslc_name )').in('relay_team_id', teamIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    Promise.all(
      combinedEventIds.map(async (eventId) => {
        const { data } = await supabase.rpc('compute_combined_standings', { p_event_id: eventId });
        return (data as any)?.standings || [];
      })
    ),
  ]);
  if (entriesRes.error) throw entriesRes.error;
  if (runnersRes.error) throw runnersRes.error;

  const entries = entriesRes.data || [];
  const combinedTotal = new Map<string, number>();
  for (const list of combined) for (const c of list) if (c?.profile_id && c.total != null) combinedTotal.set(c.profile_id, Number(c.total));

  const items = rows.map((r: any) => {
    const category: string = r.events?.category || 'track_sprint';
    const isCombined = category === 'combined';
    const unit = isCombined ? 'points' : category.startsWith('field_') ? 'metres' : 'seconds';
    let mark: number | null = null;
    if (isCombined) {
      mark = r.profile_id ? combinedTotal.get(r.profile_id) ?? null : null;
    } else {
      const e = entries.find(
        (x: any) => x.heat_id === r.heat_id && (r.relay_team_id ? x.relay_team_id === r.relay_team_id : x.profile_id === r.profile_id)
      );
      mark = e ? bestOf(e, category).value : null;
    }
    // Relay: the runners the PED set (legs 1-4), else everyone nominated
    let runners: string[] = [];
    if (r.relay_team_id) {
      const team = (runnersRes.data || []).filter((m: any) => m.relay_team_id === r.relay_team_id);
      const legs = team.filter((m: any) => m.leg_order != null && !m.is_reserve).sort((a: any, b: any) => a.leg_order - b.leg_order);
      runners = (legs.length ? legs : team).map((m: any) => m.profiles?.sslc_name).filter(Boolean);
    }
    return {
      eventName: r.events?.name || 'Event',
      eventCode: r.events?.code || '',
      category,
      gender: r.events?.gender || r.squads?.gender || null,
      place: r.place,
      points: Number(r.points) || 0,
      athleteName: r.profiles?.sslc_name || null,
      bibNumber: r.profiles?.bid_number ?? null,
      relay: !!r.relay_team_id,
      runners,
      mark,
      unit,
    };
  });
  items.sort((a, b) => a.place - b.place || a.eventName.localeCompare(b.eventName));
  return items;
}

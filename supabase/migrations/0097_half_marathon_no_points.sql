-- =============================================================================
-- 0097: The Half Marathon (HM-M / HM-W) counts for NO score at all (user, 10 Dec 2026):
-- not Overall, not Best Men's / Women's College, not Best Athlete. Its places stay in team_points
-- (medal list, certificates) but with 0 points, and the standings leave its rows out of points
-- AND medal counts (tie-breaks). allocate_event_points now gives HM 0-0-0.
-- Builds on 0095 (allocate) and 0096 (standings). Applied by hand with psql. Safe to re-run.
-- =============================================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.allocate_event_points(p_event_id uuid, p_heat_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  r_event RECORD;
  v_pts NUMERIC[];
  v_is_relay BOOLEAN;
  v_is_mixed BOOLEAN;
  v_count INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('allocate_event_points_' || p_event_id::text));

  SELECT id, name, code, category INTO r_event FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  -- A combined event is one competition: points come from any of its heats
  IF r_event.category = 'combined' THEN
    IF NOT EXISTS (SELECT 1 FROM heats WHERE id = p_heat_id AND event_id = p_event_id) THEN
      RAISE EXCEPTION 'Heat does not belong to %.', r_event.name;
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM heats WHERE id = p_heat_id AND event_id = p_event_id AND stage = 'FINAL') THEN
    RAISE EXCEPTION 'Points are awarded only from a FINAL of %.', r_event.name;
  END IF;

  v_is_mixed := upper(r_event.code) = '4X400M-MIX';
  v_is_relay := r_event.category = 'relay';
  IF upper(r_event.code) IN ('HM-M', 'HM-W') THEN
    v_pts := ARRAY[0.0, 0.0, 0.0];              -- Half Marathon: places kept (medals), no points (0097)
  ELSIF v_is_relay THEN
    v_pts := ARRAY[10.0, 6.0, 2.0];             -- relays (incl. Mixed Relay); combined events 5-3-1 since 0095
  ELSE
    v_pts := ARRAY[5.0, 3.0, 1.0];
  END IF;

  DELETE FROM team_points WHERE event_id = p_event_id;

  IF r_event.category = 'combined' THEN
    WITH st AS (
      SELECT (i->>'rank')::INTEGER AS place, (i->>'profile_id')::UUID AS profile_id
      FROM jsonb_array_elements(compute_combined_standings(p_event_id)->'standings') AS i
      WHERE (i->>'classified')::BOOLEAN AND (i->>'total')::INTEGER > 0
    ), placed AS (
      SELECT st.*, COUNT(*) OVER (PARTITION BY place) AS tied FROM st
    )
    INSERT INTO team_points (event_id, heat_id, college_id, squad_id, profile_id, place, points)
    SELECT p_event_id, p_heat_id, s.college_id, s.id, pl.profile_id, pl.place,
           (SELECT COALESCE(SUM(v_pts[k]), 0) FROM generate_series(pl.place, pl.place + pl.tied::INT - 1) k
             WHERE k <= array_length(v_pts, 1)) / pl.tied
    FROM placed pl
    JOIN profiles p ON p.id = pl.profile_id
    JOIN squads s ON s.id = p.squad_id
    WHERE pl.place <= 3;
  ELSIF r_event.category LIKE 'field%' THEN
    WITH st AS (
      SELECT (i->>'rank')::INTEGER AS place, (i->>'profile_id')::UUID AS profile_id
      FROM jsonb_array_elements(compute_field_standings(p_heat_id)->'standings') AS i
      WHERE (i->>'best_mark') IS NOT NULL
    ), placed AS (
      SELECT st.*, COUNT(*) OVER (PARTITION BY place) AS tied FROM st
    )
    INSERT INTO team_points (event_id, heat_id, college_id, squad_id, profile_id, place, points)
    SELECT p_event_id, p_heat_id, s.college_id, s.id, pl.profile_id, pl.place,
           (SELECT COALESCE(SUM(v_pts[k]), 0) FROM generate_series(pl.place, pl.place + pl.tied::INT - 1) k
             WHERE k <= array_length(v_pts, 1)) / pl.tied
    FROM placed pl
    JOIN profiles p ON p.id = pl.profile_id
    JOIN squads s ON s.id = p.squad_id
    WHERE pl.place <= 3;
  ELSE
    WITH f AS (
      SELECT ha.heat_id, ha.profile_id, ha.relay_team_id,
             COALESCE(p.squad_id, rt.squad_id) AS squad_id,
             COALESCE(sp.college_id, srt.college_id) AS college_id,
             tr.time_seconds
      FROM heats h
      JOIN heat_athletes ha ON ha.heat_id = h.id
      JOIN track_results tr ON tr.heat_athlete_id = ha.id
      LEFT JOIN profiles p ON ha.profile_id = p.id
      LEFT JOIN squads sp ON p.squad_id = sp.id
      LEFT JOIN relay_teams rt ON ha.relay_team_id = rt.id
      LEFT JOIN squads srt ON rt.squad_id = srt.id
      WHERE h.event_id = p_event_id AND h.stage = 'FINAL'
        AND tr.status = 'FINISHED' AND tr.time_seconds IS NOT NULL
    ), placed AS (
      SELECT f.*, RANK() OVER (ORDER BY time_seconds) AS place,
             COUNT(*) OVER (PARTITION BY time_seconds) AS tied
      FROM f
    )
    INSERT INTO team_points (event_id, heat_id, college_id, squad_id, profile_id, relay_team_id, place, points)
    SELECT p_event_id, pl.heat_id, pl.college_id, pl.squad_id, pl.profile_id, pl.relay_team_id, pl.place,
           (SELECT COALESCE(SUM(v_pts[k]), 0) FROM generate_series(pl.place::INT, (pl.place + pl.tied - 1)::INT) k
             WHERE k <= array_length(v_pts, 1)) / pl.tied
    FROM placed pl
    WHERE pl.place <= 3 AND pl.squad_id IS NOT NULL;
  END IF;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'status', 'SUCCESS',
    'event_id', p_event_id,
    'heat_id', p_heat_id,
    'placers_awarded', v_count,
    'is_relay', v_is_relay,
    'is_mixed_relay', v_is_mixed,
    'counts_for', CASE
      WHEN upper(r_event.code) IN ('HM-M', 'HM-W') THEN 'none'
      WHEN v_is_mixed THEN 'overall_only'
      ELSE 'overall_and_division'
    END
  );
END;
$function$;

-- HM rows already scored: keep the places, drop the points
UPDATE team_points tp SET points = 0
FROM events e
WHERE e.id = tp.event_id AND upper(e.code) IN ('HM-M', 'HM-W') AND tp.points <> 0;

CREATE OR REPLACE FUNCTION public.get_championship_standings()
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_combined JSONB;
  v_mens JSONB;
  v_womens JSONB;
  v_best_men JSONB;
  v_best_women JSONB;
BEGIN
  -- Overall College Championship: every event except the Half Marathon (0097), Mixed Relay included
  SELECT jsonb_agg(row_to_json(r)::jsonb ORDER BY r.rank)
  INTO v_combined
  FROM (
    SELECT ROW_NUMBER() OVER (ORDER BY total_points DESC, golds DESC, silvers DESC, bronzes DESC, college_name) AS rank, t.*
    FROM (
      SELECT
        c.id AS college_id, c.name AS college_name, c.code AS college_code, c.district,
        COALESCE(SUM(sc.college_points), 0) AS total_points,
        COALESCE(SUM(sc.college_points) FILTER (WHERE NOT sc.is_relay), 0) AS individual_points,
        COALESCE(SUM(sc.college_points) FILTER (WHERE sc.is_relay), 0) AS relay_points,
        COUNT(sc.id) FILTER (WHERE sc.place = 1) AS golds,
        COUNT(sc.id) FILTER (WHERE sc.place = 2) AS silvers,
        COUNT(sc.id) FILTER (WHERE sc.place = 3) AS bronzes
      FROM colleges c
      LEFT JOIN championship_scored_points sc ON sc.college_id = c.id AND NOT sc.is_half_marathon
      GROUP BY c.id, c.name, c.code, c.district
    ) t
  ) r;

  -- Best Men's / Women's College: that division's events, relays included (Half Marathon (0097) and Mixed Relay excluded)
  SELECT jsonb_agg(row_to_json(r)::jsonb ORDER BY r.rank)
  INTO v_mens
  FROM (
    SELECT ROW_NUMBER() OVER (ORDER BY total_points DESC, golds DESC, silvers DESC, bronzes DESC, college_name) AS rank, t.*
    FROM (
      SELECT
        c.id AS college_id, c.name AS college_name, c.code AS college_code,
        COALESCE(SUM(sc.college_points), 0) AS total_points,
        COUNT(sc.id) FILTER (WHERE sc.place = 1) AS golds,
        COUNT(sc.id) FILTER (WHERE sc.place = 2) AS silvers,
        COUNT(sc.id) FILTER (WHERE sc.place = 3) AS bronzes
      FROM colleges c
      JOIN squads s ON s.college_id = c.id AND s.gender = 'men'
      LEFT JOIN championship_scored_points sc ON sc.squad_id = s.id AND NOT sc.is_mixed AND NOT sc.is_half_marathon
      GROUP BY c.id, c.name, c.code
    ) t
  ) r;

  SELECT jsonb_agg(row_to_json(r)::jsonb ORDER BY r.rank)
  INTO v_womens
  FROM (
    SELECT ROW_NUMBER() OVER (ORDER BY total_points DESC, golds DESC, silvers DESC, bronzes DESC, college_name) AS rank, t.*
    FROM (
      SELECT
        c.id AS college_id, c.name AS college_name, c.code AS college_code,
        COALESCE(SUM(sc.college_points), 0) AS total_points,
        COUNT(sc.id) FILTER (WHERE sc.place = 1) AS golds,
        COUNT(sc.id) FILTER (WHERE sc.place = 2) AS silvers,
        COUNT(sc.id) FILTER (WHERE sc.place = 3) AS bronzes
      FROM colleges c
      JOIN squads s ON s.college_id = c.id AND s.gender = 'women'
      LEFT JOIN championship_scored_points sc ON sc.squad_id = s.id AND NOT sc.is_mixed AND NOT sc.is_half_marathon
      GROUP BY c.id, c.name, c.code
    ) t
  ) r;

  -- Best Male / Female Athlete: the athlete's best single final performance (0094); Half Marathon (0094),
  -- Decathlon and Heptathlon (0096) out
  WITH perf AS (
    SELECT f.*, ROW_NUMBER() OVER (PARTITION BY f.profile_id ORDER BY f.wa_points DESC, f.event_code) AS n
    FROM wa_final_performances() f
    WHERE upper(f.event_code) NOT IN ('HM-M', 'HM-W', 'DEC-M', 'HEP-W')
  ), per_athlete AS (
    SELECT
      p.id AS profile_id, p.sslc_name AS athlete_name, p.usn, p.bid_number,
      c.name AS college_name, c.code AS college_code, s.gender,
      COALESCE(MAX(pf.wa_points), 0) AS total_points,
      COUNT(*) AS events_count,
      MAX(pf.wa_points) FILTER (WHERE pf.n = 1) AS best_points,
      jsonb_agg(jsonb_build_object('event', pf.event_name, 'points', pf.wa_points, 'mark', pf.mark, 'unit', pf.mark_unit) ORDER BY pf.n) AS events,
      MAX(pf.event_name) FILTER (WHERE pf.n = 1) AS best_event,
      MAX(pf.mark) FILTER (WHERE pf.n = 1) AS best_mark,
      MAX(pf.mark_unit) FILTER (WHERE pf.n = 1) AS best_mark_unit,
      MAX(pf.wa_points) FILTER (WHERE pf.n = 2) AS second_points,
      MAX(pf.event_name) FILTER (WHERE pf.n = 2) AS second_event,
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND NOT sc.is_half_marathon AND sc.place = 1) AS golds,
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND NOT sc.is_half_marathon AND sc.place = 2) AS silvers,
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND NOT sc.is_half_marathon AND sc.place = 3) AS bronzes
    FROM perf pf
    JOIN profiles p ON p.id = pf.profile_id
    JOIN squads s ON s.id = p.squad_id
    JOIN colleges c ON c.id = s.college_id
    GROUP BY p.id, p.sslc_name, p.usn, p.bid_number, c.name, c.code, s.gender
  ), ranked AS (
    SELECT ROW_NUMBER() OVER (PARTITION BY gender ORDER BY total_points DESC, second_points DESC NULLS LAST, athlete_name) AS rank, a.*
    FROM per_athlete a
  )
  SELECT
    jsonb_agg(to_jsonb(r) - 'gender' ORDER BY r.rank) FILTER (WHERE r.gender = 'men'),
    jsonb_agg(to_jsonb(r) - 'gender' ORDER BY r.rank) FILTER (WHERE r.gender = 'women')
  INTO v_best_men, v_best_women
  FROM ranked r;

  RETURN jsonb_build_object(
    'success', true,
    'combined', COALESCE(v_combined, '[]'::jsonb),
    'mens', COALESCE(v_mens, '[]'::jsonb),
    'womens', COALESCE(v_womens, '[]'::jsonb),
    'best_male_athletes', COALESCE(v_best_men, '[]'::jsonb),
    'best_female_athletes', COALESCE(v_best_women, '[]'::jsonb),
    'rules', jsonb_build_object(
      'college_individual_and_combined', jsonb_build_array(5, 3, 1),
      'college_relay', jsonb_build_array(10, 6, 2),
      'relay_counts_for', 'overall_and_division',
      'mixed_relay_counts_for', 'overall_only',
      'half_marathon_counts_for', 'none',
      'best_athlete', 'world_athletics_scoring_tables_2025_best_single_final_performance_excluding_relays_half_marathon_and_combined_events'
    )
  );
END;
$function$;

COMMIT;

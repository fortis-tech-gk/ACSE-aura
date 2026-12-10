-- =============================================================================
-- 0096: Decathlon / Heptathlon no longer count for Best Male / Female Athlete (user, 10 Dec 2026).
-- Best Athlete = best single final performance in World Athletics points; relays, Half Marathon,
-- Decathlon and Heptathlon do not count. College points unchanged (combined 5-3-1, 0095).
-- Applied by hand with psql. Safe to re-run.
-- =============================================================================
BEGIN;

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
  -- Overall College Championship: every event, Mixed Relay and Half Marathon included (0094)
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
      LEFT JOIN championship_scored_points sc ON sc.college_id = c.id
      GROUP BY c.id, c.name, c.code, c.district
    ) t
  ) r;

  -- Best Men's / Women's College: that division's events, relays included (Half Marathon included, Mixed Relay excluded, 0094)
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
      LEFT JOIN championship_scored_points sc ON sc.squad_id = s.id AND NOT sc.is_mixed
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
      LEFT JOIN championship_scored_points sc ON sc.squad_id = s.id AND NOT sc.is_mixed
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
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND sc.place = 1) AS golds,
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND sc.place = 2) AS silvers,
      (SELECT COUNT(*) FROM championship_scored_points sc WHERE sc.profile_id = p.id AND NOT sc.is_relay AND sc.place = 3) AS bronzes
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
      'half_marathon_counts_for', 'overall_and_division',
      'best_athlete', 'world_athletics_scoring_tables_2025_best_single_final_performance_excluding_relays_half_marathon_and_combined_events'
    )
  );
END;
$function$;

COMMIT;

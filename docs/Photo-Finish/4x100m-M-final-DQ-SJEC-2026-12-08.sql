-- 4x100m Men final (7 Dec 2026): SJEC (1st, 45.10) disqualified for an illegal lane change, decided 8 Dec
-- (user). Result set to DQ, points re-allocated: MSRIT 1st, SDMIT 2nd, SCEM 3rd. No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE dq ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, e.id event_id
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL'
JOIN heat_athletes ha ON ha.heat_id=h.id JOIN relay_teams rt ON rt.id=ha.relay_team_id
JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code='SJEC'
WHERE e.code='4X100M-M';
DO $$ BEGIN IF (SELECT count(*) FROM dq) <> 1 THEN RAISE EXCEPTION 'SJEC final entry not found'; END IF; END $$;
SELECT submit_track_result(ha_id, NULL, NULL, NULL, 'DQ', 'Illegal lane change', :off::uuid) AS dq FROM dq;
SELECT allocate_event_points(event_id, heat_id)->>'placers_awarded' AS placers FROM dq;

-- Checks
SELECT ha.lane_number, c.code, tr.time_seconds, tr.status, tr.dq_rule FROM dq JOIN heat_athletes ha ON ha.heat_id=dq.heat_id
JOIN track_results tr ON tr.heat_athlete_id=ha.id JOIN relay_teams rt ON rt.id=ha.relay_team_id
JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id ORDER BY tr.time_seconds NULLS LAST;
SELECT tp.place, tp.points, c.code FROM team_points tp JOIN colleges c ON c.id=tp.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='4X100M-M') ORDER BY 1;
COMMIT;

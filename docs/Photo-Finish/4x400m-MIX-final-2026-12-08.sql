-- 4x400m Mixed Relay final, Day 2 (8 Dec 2026), from the vendor's final sheet (WhatsApp screenshot).
-- Final heat was made by 4x400m-MIX-heats-2026-12-08.sql (lanes from the final start list). No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, code text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'AIET',248.26),(2,'SCEM',251.79),(3,'KVGCE',257.06),(4,'BMSCE',257.94),
(5,'MSRIT',280.57),(6,'SJEC',283.69),(7,'RNSIT',290.28),(8,'RVCE',292.90);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, ha.id ha_id, h.id heat_id, e.id event_id FROM fin JOIN events e ON e.code='4X400M-MIX'
JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' AND h.status='ON_TRACK'
JOIN heat_athletes ha ON ha.heat_id=h.id JOIN relay_teams rt ON rt.id=ha.relay_team_id
JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code=fin.code;
DO $$ BEGIN IF (SELECT count(*) FROM ft) <> 8 THEN RAISE EXCEPTION 'team match'; END IF; END $$;
SELECT count(submit_track_result(ha_id, secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results FROM ft;
UPDATE heats SET status='COMPLETED' WHERE id=(SELECT DISTINCT heat_id FROM ft);
SELECT allocate_event_points(event_id, heat_id)->>'placers_awarded' AS placers FROM ft LIMIT 1;
SELECT tp.place, tp.points, c.code FROM team_points tp JOIN colleges c ON c.id=tp.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='4X400M-MIX') ORDER BY 1, 3;
COMMIT;

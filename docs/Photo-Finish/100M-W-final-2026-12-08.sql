-- 100m Women final, Day 2 (8 Dec 2026), from the vendor's final sheet (docs/Day-2/WOMENS 100m Run FINAL.pdf).
-- Semis were loaded earlier (100H-W-final-100M-W-semis-2026-12-08.sql) without qualifiers: the 8 finalists
-- are marked Q in their semi. Final = normal later-round heat, lane = finishing order (DNF 2620 lane 8).
-- Entered by SQL: no PED result push, no announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'2066','FINISHED',13.98),(2,'2618','FINISHED',14.04),(3,'2532','FINISHED',14.34),(4,'2229','FINISHED',14.60),
(5,'2639','FINISHED',15.06),(6,'2448','FINISHED',15.09),(7,'2446','FINISHED',15.70),(8,'2620','DNF',NULL);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, p.id profile_id, e.id event_id FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code='100M-W';
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 8
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='100M-W' AND h.stage='FINAL')
     OR (SELECT count(*) FROM ft JOIN heat_athletes ha ON ha.profile_id=ft.profile_id
         JOIN heats h ON h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='SEMI_FINAL' AND h.status='COMPLETED') <> 8
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, ft
WHERE h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='SEMI_FINAL' AND ha.profile_id=ft.profile_id;

INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Entered from the photo finish vendor''s final result sheet.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code='100M-W';
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, ft.profile_id, ft.pos, true, now() FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, ft.st, '', :off::uuid)) AS results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED' WHERE stage='FINAL' AND event_id=(SELECT id FROM events WHERE code='100M-W');
SELECT allocate_event_points(e.id, h.id)->>'placers_awarded' AS placers
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' WHERE e.code='100M-W';

-- Checks
SELECT h.stage, h.status, count(DISTINCT h.id) heats, count(*) n, count(tr.*) FILTER (WHERE tr.status='FINISHED') times,
  count(tr.*) FILTER (WHERE tr.status='DNF') dnf, count(ha.qualified_as) q
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE h.event_id=(SELECT id FROM events WHERE code='100M-W') AND h.stage<>'HEATS' GROUP BY 1,2 ORDER BY 1 DESC;
SELECT tp.place, tp.points, p.bid_number, c.code FROM team_points tp JOIN profiles p ON p.id=tp.profile_id
JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='100M-W') ORDER BY 1;
COMMIT;

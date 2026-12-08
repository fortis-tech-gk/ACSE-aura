-- 100m Men final, Day 2 (8 Dec 2026), from the vendor's final sheet (docs/Day-2/MENS 100m Run FINAL.pdf).
-- Only the final is entered (heats/semis not loaded): heats closed from the roll call (813 MSRIT ran the
-- final but was not scanned -> marked present first), the 8 finalists Q in their heat, heats COMPLETED
-- without times. Final = normal later-round heat, lane = finishing order. 6th 1088: sheet prints 11.65
-- (a stray 11.710 beside it) -> 11.65. Entered by SQL on purpose: no PED result push (user: don't announce).
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'1284',10.93),(2,'187',11.19),(3,'992',11.21),(4,'813',11.47),
(5,'1347',11.55),(6,'1088',11.65),(7,'966',11.69),(8,'1147',11.70);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, p.id profile_id, e.id event_id FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code='100M-M';
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 8
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='100M-M' AND (h.stage<>'HEATS' OR h.status<>'SCHEDULED'))
     OR (SELECT count(*) FROM ft JOIN heat_athletes ha ON ha.profile_id=ft.profile_id JOIN heats h ON h.id=ha.heat_id AND h.event_id=ft.event_id) <> 8
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

UPDATE roll_call_entries rce SET status='REPORTED', reported_at=coalesce(rce.reported_at, now())
FROM roll_calls r, ft WHERE r.id=rce.roll_call_id AND r.event_id=ft.event_id AND r.stage='HEATS'
  AND rce.profile_id=ft.profile_id AND rce.status<>'REPORTED';
SELECT close_premade_heats((SELECT id FROM events WHERE code='100M-M'), 'HEATS', :off::uuid, false) AS closed;
UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, ft
WHERE h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='HEATS' AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Heat times not given by the photo finish vendor (final sheet only).'
WHERE event_id=(SELECT id FROM events WHERE code='100M-M') AND stage='HEATS';

INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Entered from the photo finish vendor''s final result sheet.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code='100M-M';
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, ft.profile_id, ft.pos, true, now() FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED' WHERE stage='FINAL' AND event_id=(SELECT id FROM events WHERE code='100M-M');
SELECT allocate_event_points(e.id, h.id)->>'placers_awarded' AS placers
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' WHERE e.code='100M-M';

-- Checks
SELECT h.stage, h.status, count(DISTINCT h.id) heats, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) times, count(ha.qualified_as) q
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE h.event_id=(SELECT id FROM events WHERE code='100M-M') GROUP BY 1,2 ORDER BY 1 DESC;
SELECT tp.place, tp.points, p.bid_number, c.code FROM team_points tp JOIN profiles p ON p.id=tp.profile_id
JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='100M-M') ORDER BY 1;
COMMIT;

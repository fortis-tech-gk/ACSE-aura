-- 400m Hurdles Men final, 7 Dec 2026, from the vendor's signed final result sheet (8 finalists).
-- Lanes not on the sheet: lane = finishing order. 1246 DNS. Finalists marked Q in their heat.
\set ev '(SELECT id FROM events WHERE code=''400H-M'')'
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
 (1,'1154','FINISHED',61.75),(2,'502','FINISHED',62.74),(3,'1267','FINISHED',65.08),(4,'1156','FINISHED',65.94),
 (5,'508','FINISHED',67.17),(6,'997','FINISHED',75.42),(7,'943','FINISHED',80.12),(8,'1246','DNS',NULL);

UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, profiles p, fin
WHERE h.id=ha.heat_id AND h.event_id=:ev AND h.stage='HEATS' AND p.id=ha.profile_id AND p.bid_number::text=fin.bib;

INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
VALUES (:ev, '3b10fd37-7f2a-45a6-ada9-fccacae025b5', 'FINAL', 1, 'ON_TRACK', now(), now(),
  'Entered from the photo finish vendor''s signed final result sheet.');
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, fin.pos, true, now() FROM fin JOIN profiles p ON p.bid_number::text=fin.bib
JOIN heats h ON h.event_id=:ev AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, fin.secs, NULL, NULL, fin.st, '', :off::uuid)) AS results
FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN heat_athletes ha ON ha.profile_id=p.id
JOIN heats h ON h.id=ha.heat_id AND h.event_id=:ev AND h.stage='FINAL';
UPDATE heats SET status='COMPLETED' WHERE event_id=:ev AND stage='FINAL';
SELECT allocate_event_points((SELECT id FROM events WHERE code='400H-M'), (SELECT id FROM heats WHERE event_id=:ev AND stage='FINAL'));

SELECT (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id WHERE h.event_id=:ev AND h.stage='HEATS' AND ha.qualified_as='Q') q_marked;
SELECT ha.lane_number, p.bid_number, p.sslc_name, tr.status, tr.time_seconds, tp.place, tp.points
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN team_points tp ON tp.event_id=h.event_id AND tp.profile_id=p.id
WHERE h.event_id=:ev AND h.stage='FINAL' ORDER BY 1;
COMMIT;

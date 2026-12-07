-- 400m Hurdles Women, 7 Dec 2026: vendor gave only the final sheet (7 finalists, no heat times).
-- Heats: roll call closed (7 scanned = ran, 3 not scanned = DNS), the 7 marked Q, no heat times.
-- Final: lane = finishing order, 2463 + 2476 DNF, then points.
\set ev '(SELECT id FROM events WHERE code=''400H-W'')'
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
 (1,'2571','FINISHED',78.99),(2,'2538','FINISHED',84.38),(3,'2628','FINISHED',84.71),(4,'2171','FINISHED',94.49),
 (5,'2524','FINISHED',106.33),(6,'2463','DNF',NULL),(7,'2476','DNF',NULL);

SELECT close_premade_heats((SELECT id FROM events WHERE code='400H-W'), 'HEATS', :off::uuid, false) AS closed;
UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, profiles p, fin
WHERE h.id=ha.heat_id AND h.event_id=:ev AND h.stage='HEATS' AND p.id=ha.profile_id AND p.bid_number::text=fin.bib;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Heat times not given by the photo finish vendor: athletes who ran are listed without a time.'
WHERE event_id=:ev AND stage='HEATS';

INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
VALUES (:ev, '48e1617d-1c9a-4e54-9a2d-20bd9b7062b4', 'FINAL', 1, 'ON_TRACK', now(), now(),
  'Entered from the photo finish vendor''s final result sheet.');
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, fin.pos, true, now() FROM fin JOIN profiles p ON p.bid_number::text=fin.bib
JOIN heats h ON h.event_id=:ev AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, fin.secs, NULL, NULL, fin.st, '', :off::uuid)) AS results
FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN heat_athletes ha ON ha.profile_id=p.id
JOIN heats h ON h.id=ha.heat_id AND h.event_id=:ev AND h.stage='FINAL';
UPDATE heats SET status='COMPLETED' WHERE event_id=:ev AND stage='FINAL';
SELECT allocate_event_points((SELECT id FROM events WHERE code='400H-W'), (SELECT id FROM heats WHERE event_id=:ev AND stage='FINAL'));

SELECT h.stage, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran, count(*) FILTER (WHERE ha.qualified_as='Q') q, count(i.*) dns
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id
WHERE h.event_id=:ev GROUP BY 1;
SELECT ha.lane_number, p.bid_number, p.sslc_name, tr.status, tr.time_seconds, tp.place, tp.points
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN team_points tp ON tp.event_id=h.event_id AND tp.profile_id=p.id
WHERE h.event_id=:ev AND h.stage='FINAL' ORDER BY 1;
COMMIT;

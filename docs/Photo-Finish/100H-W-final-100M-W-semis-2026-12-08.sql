-- Day 2 (8 Dec 2026), from the photo finish vendor's sheets in docs/Day-2:
--  * 100m Hurdles Women: vendor gave only the final (no heat times, no semis). Heats closed from the
--    roll call (2358 MSRIT ran the final but was not scanned -> marked present first); the 8 finalists Q
--    in their heat; heats COMPLETED without times. Final = normal later-round heat, lane = finishing order.
--  * 100m Women semi-finals (3): times, DQ 2355, DNS 2097 + 2207. Final qualifiers not given yet.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'2619',18.75),(2,'2358',19.22),(3,'2628',19.54),(4,'2523',20.16),
(5,'2573',21.64),(6,'2171',21.79),(7,'2226',22.82),(8,'2076',41.52);
CREATE TEMP TABLE sem(heat int, bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO sem VALUES
(1,'2066','FINISHED',14.00),(1,'2620','FINISHED',14.62),(1,'2639','FINISHED',14.97),(1,'2263','FINISHED',15.20),
(1,'2001','FINISHED',15.64),(1,'2443','FINISHED',16.20),(1,'2355','DQ',NULL),(1,'2097','DNS',NULL),
(2,'2532','FINISHED',14.53),(2,'2448','FINISHED',14.85),(2,'2446','FINISHED',14.97),(2,'2078','FINISHED',15.54),
(2,'2312','FINISHED',15.75),(2,'2417','FINISHED',15.99),(2,'2399','FINISHED',16.10),(2,'2207','DNS',NULL),
(3,'2618','FINISHED',14.20),(3,'2229','FINISHED',14.60),(3,'2199','FINISHED',15.20),(3,'2567','FINISHED',15.23),
(3,'2503','FINISHED',15.50),(3,'2230','FINISHED',15.67),(3,'2337','FINISHED',16.45),(3,'2046','FINISHED',16.75);

CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, p.id profile_id, e.id event_id FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code='100H-W';
CREATE TEMP TABLE se ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, sem.st, sem.secs
FROM sem JOIN profiles p ON p.bid_number::text=sem.bib JOIN events e ON e.code='100M-W'
JOIN heats h ON h.event_id=e.id AND h.stage='SEMI_FINAL' AND h.heat_number=sem.heat
JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=p.id;
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 8 OR (SELECT count(*) FROM se) <> 24
     OR (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
         WHERE e.code='100M-W' AND h.stage='SEMI_FINAL') <> 24
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='100H-W' AND (h.stage<>'HEATS' OR h.status<>'SCHEDULED'))
     OR (SELECT count(*) FROM ft JOIN heat_athletes ha ON ha.profile_id=ft.profile_id JOIN heats h ON h.id=ha.heat_id AND h.event_id=ft.event_id) <> 8
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

-- 100mH W heats: close from the roll call, finalists Q
UPDATE roll_call_entries rce SET status='REPORTED', reported_at=coalesce(rce.reported_at, now())
FROM roll_calls r, ft WHERE r.id=rce.roll_call_id AND r.event_id=ft.event_id AND r.stage='HEATS'
  AND rce.profile_id=ft.profile_id AND rce.status<>'REPORTED';
SELECT close_premade_heats((SELECT id FROM events WHERE code='100H-W'), 'HEATS', :off::uuid, false) AS closed;
UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, ft
WHERE h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='HEATS' AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Heat times not given by the photo finish vendor (final sheet only).'
WHERE event_id=(SELECT id FROM events WHERE code='100H-W') AND stage='HEATS';

-- 100mH W final
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Entered from the photo finish vendor''s final result sheet.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code='100H-W';
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, ft.profile_id, ft.pos, true, now() FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS hurdles_results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED' WHERE stage='FINAL' AND event_id=(SELECT id FROM events WHERE code='100H-W');
SELECT allocate_event_points(e.id, h.id)->>'placers_awarded' AS placers
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' WHERE e.code='100H-W';

-- 100m W semis
UPDATE heat_athletes ha SET call_room_reported=false, call_room_reported_at=NULL FROM se WHERE se.ha_id=ha.id AND se.st='DNS';
INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes)
SELECT ha_id, :off::uuid, 'DNS', 'DNS on the photo finish semi-final result sheet.' FROM se WHERE st='DNS';
SELECT count(submit_track_result(ha_id, secs, NULL, NULL, st, '', :off::uuid)) AS semi_results FROM se WHERE st <> 'DNS';
UPDATE heats SET status='COMPLETED' WHERE id IN (SELECT heat_id FROM se);

-- Checks
SELECT e.code, h.stage, h.heat_number hn, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) FILTER (WHERE tr.status='FINISHED') times, count(tr.*) FILTER (WHERE tr.status IN ('DNF','DQ')) dq, count(i.*) dns,
  coalesce(string_agg(ha.qualified_as,''),'') q
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id AND i.reported_status='DNS'
WHERE e.code='100H-W' OR (e.code='100M-W' AND h.stage='SEMI_FINAL')
GROUP BY 1,2,3,4 ORDER BY 1,2 DESC,3;
SELECT tp.place, tp.points, p.bid_number, c.code FROM team_points tp JOIN events e ON e.id=tp.event_id
JOIN profiles p ON p.id=tp.profile_id JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE e.code='100H-W' ORDER BY 1;
COMMIT;

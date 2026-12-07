-- 4x100m Men + Women finals, 7 Dec 2026, from the vendor's final sheets (photos). Lane = finishing order.
-- Men: semis had no times from the vendor -> semis COMPLETED without times, the 8 finalists Q in their semi.
-- Women: vendor gave only the final (no heat times, no semis). Heats closed from the roll call; MSRIT and
--   SDMIT ran the final but were not scanned, so marked present first. 8 finalists Q in their heat.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE fin(ev text, pos int, code text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
 ('4X100M-M',1,'SJEC',45.10),('4X100M-M',2,'MSRIT',45.75),('4X100M-M',3,'SDMIT',46.16),('4X100M-M',4,'SCEM',46.37),
 ('4X100M-M',5,'VTU',46.46),('4X100M-M',6,'NHCE',47.22),('4X100M-M',7,'VVCE',47.71),('4X100M-M',8,'RNSIT',48.07),
 ('4X100M-W',1,'VCET',55.95),('4X100M-W',2,'BMSCE',59.98),('4X100M-W',3,'RNSIT',60.76),('4X100M-W',4,'SCEM',61.67),
 ('4X100M-W',5,'MSRIT',61.73),('4X100M-W',6,'MITE',63.46),('4X100M-W',7,'SDMIT',64.30),('4X100M-W',8,'DRAIT',64.69);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, e.id event_id, rt.id team_id FROM fin JOIN events e ON e.code=fin.ev
JOIN relay_teams rt ON rt.event_id=e.id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code=fin.code;
DO $$ BEGIN IF (SELECT count(*) FROM ft) <> 16 THEN RAISE EXCEPTION 'team match'; END IF; END $$;

-- Women heats
UPDATE roll_call_entries rce SET status='REPORTED'
FROM roll_calls r, ft WHERE r.id=rce.roll_call_id AND r.event_id=ft.event_id AND r.stage='HEATS' AND ft.ev='4X100M-W'
  AND rce.relay_team_id=ft.team_id AND rce.status<>'REPORTED';
SELECT close_premade_heats((SELECT id FROM events WHERE code='4X100M-W'), 'HEATS', :off::uuid, false) AS closed_w;
UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, ft
WHERE h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='HEATS' AND ft.ev='4X100M-W' AND ha.relay_team_id=ft.team_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Heat times not given by the photo finish vendor (final sheet only).'
WHERE event_id=(SELECT id FROM events WHERE code='4X100M-W') AND stage='HEATS';

-- Men semis
UPDATE heat_athletes ha SET qualified_as='Q' FROM heats h, ft
WHERE h.id=ha.heat_id AND h.event_id=ft.event_id AND h.stage='SEMI_FINAL' AND ft.ev='4X100M-M' AND ha.relay_team_id=ft.team_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Semi-final times not given by the photo finish vendor (final sheet only).'
WHERE event_id=(SELECT id FROM events WHERE code='4X100M-M') AND stage='SEMI_FINAL';

-- Finals
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Entered from the photo finish vendor''s final result sheet.'
FROM (VALUES ('4X100M-M','194cfbee-d59f-4f95-abbe-6e37173b6217'::uuid),('4X100M-W','08b3bad4-c844-4dcc-a92e-dd82b4071f6c'::uuid)) v(code, si)
JOIN events e ON e.code=v.code;
INSERT INTO heat_athletes (heat_id, relay_team_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, ft.team_id, ft.pos, true, now() FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL';
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.relay_team_id=ft.team_id;
UPDATE heats SET status='COMPLETED' WHERE stage='FINAL' AND event_id IN (SELECT id FROM events WHERE code IN ('4X100M-M','4X100M-W'));
SELECT e.code, allocate_event_points(e.id, h.id)->>'placers_awarded' placers
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' WHERE e.code IN ('4X100M-M','4X100M-W');

-- Checks
SELECT e.code, h.stage, count(DISTINCT h.id) heats, string_agg(DISTINCT h.status,',') st, count(*) n,
  count(*) FILTER (WHERE ha.call_room_reported) ran, count(*) FILTER (WHERE ha.qualified_as='Q') q, count(tr.*) times
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE e.code IN ('4X100M-M','4X100M-W') GROUP BY 1,2 ORDER BY 1,2 DESC;
SELECT e.code, tp.place, tp.points, c.code college FROM team_points tp JOIN events e ON e.id=tp.event_id
JOIN relay_teams rt ON rt.id=tp.relay_team_id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id
WHERE e.code IN ('4X100M-M','4X100M-W') ORDER BY 1,2;
COMMIT;

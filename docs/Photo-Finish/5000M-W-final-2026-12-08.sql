-- 5000m Women final, Day 2 (8 Dec 2026), from the vendor's final sheet (WhatsApp screenshot, 6 listed).
-- One start-list section. Closed from the roll call (all 6 were scanned; the unscanned are DNS). Times for the 6 on the sheet;
-- the other runners have no time from the vendor. No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'2148',1205.33),(2,'2569',1416.51),(3,'2452',1423.99),(4,'2231',1526.49),(5,'2535',1610.00),(6,'2190',1829.60);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, p.id profile_id, e.id event_id FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code='5000M-W';
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 6
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='5000M-W' AND (h.stage<>'FINAL' OR h.status<>'SCHEDULED'))
     OR (SELECT count(*) FROM ft JOIN heat_athletes ha ON ha.profile_id=ft.profile_id JOIN heats h ON h.id=ha.heat_id AND h.event_id=ft.event_id) <> 6
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

UPDATE roll_call_entries rce SET status='REPORTED', reported_at=coalesce(rce.reported_at, now())
FROM roll_calls r, ft WHERE r.id=rce.roll_call_id AND r.event_id=ft.event_id AND r.stage='FINAL'
  AND rce.profile_id=ft.profile_id AND rce.status<>'REPORTED';
SELECT close_premade_heats((SELECT id FROM events WHERE code='5000M-W'), 'FINAL', :off::uuid, false) AS closed;
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Vendor final sheet lists 6 runners only.'
WHERE event_id=(SELECT id FROM events WHERE code='5000M-W') AND stage='FINAL';
SELECT allocate_event_points(e.id, (SELECT id FROM heats WHERE event_id=e.id AND stage='FINAL' ORDER BY heat_number LIMIT 1))->>'placers_awarded' AS placers
FROM events e WHERE e.code='5000M-W';

-- Checks
SELECT h.heat_number, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran, count(tr.*) times
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE h.event_id=(SELECT id FROM events WHERE code='5000M-W') GROUP BY 1,2 ORDER BY 1;
SELECT tp.place, tp.points, p.bid_number, c.code FROM team_points tp JOIN profiles p ON p.id=tp.profile_id
JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='5000M-W') ORDER BY 1;
COMMIT;

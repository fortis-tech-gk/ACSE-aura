-- Half Marathon Men + Women finals, Day 3 (9 Dec 2026), from the vendor's final sheets (Downloads, 9 Dec).
-- The roll call was already closed (heats ON_TRACK). Times for the runners on the sheets (W 6, M 12); the other
-- scanned runners have no time from the vendor (same as the 5000m finals). Points by allocate_event_points. No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 9 Dec 2026, do not run again
CREATE TEMP TABLE fin(ev text, pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
('HM-W',1,'2148',6244.00),('HM-W',2,'2231',8198.00),('HM-W',3,'2460',8351.00),('HM-W',4,'2511',9233.00),('HM-W',5,'2017',9462.00),('HM-W',6,'2302',9732.00),
('HM-M',1,'735',5212.00),('HM-M',2,'173',5338.00),('HM-M',3,'772',5393.00),('HM-M',4,'773',5650.00),('HM-M',5,'634',5659.00),('HM-M',6,'1323',5823.00),
('HM-M',7,'183',5922.00),('HM-M',8,'1212',5941.00),('HM-M',9,'1144',6012.00),('HM-M',10,'996',6054.00),('HM-M',11,'548',6149.00),('HM-M',12,'114',6280.00);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, ha.id ha_id, h.id heat_id, e.id event_id
FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code=fin.ev
JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=p.id
WHERE ha.call_room_reported;
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 18
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code IN ('HM-M','HM-W') AND (h.stage<>'FINAL' OR h.status<>'ON_TRACK'))
     OR EXISTS (SELECT 1 FROM track_results tr JOIN heat_athletes ha ON ha.id=tr.heat_athlete_id JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id WHERE e.code IN ('HM-M','HM-W'))
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

SELECT count(submit_track_result(ha_id, secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results FROM ft;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = coalesce(call_room_close_note,'') || ' Vendor final sheet lists the finishers only.'
WHERE event_id IN (SELECT id FROM events WHERE code IN ('HM-M','HM-W')) AND stage='FINAL';
SELECT e.code, allocate_event_points(e.id, (SELECT id FROM heats WHERE event_id=e.id AND stage='FINAL' ORDER BY heat_number LIMIT 1))->>'placers_awarded' AS placers
FROM events e WHERE e.code IN ('HM-M','HM-W');

-- Checks
SELECT e.code, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran, count(tr.*) times
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE e.code IN ('HM-M','HM-W') GROUP BY 1,2 ORDER BY 1;
SELECT e.code, tp.place, tp.points, p.bid_number, c.code college FROM team_points tp JOIN events e ON e.id=tp.event_id JOIN profiles p ON p.id=tp.profile_id
JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE e.code IN ('HM-M','HM-W') ORDER BY 1,2;
COMMIT;

-- 5000m Men final, Day 2 (8 Dec 2026), from the vendor's final sheet (WhatsApp screenshot, top 10 only).
-- One race in 2 start-list sections (premade FINAL heats 1 + 2). Closed from the roll call (183 AIET ran
-- but was not scanned -> marked present first; the unscanned are DNS). Times for the 10 on the sheet;
-- the other runners have no time from the vendor. Points over both sections. No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE fin(pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
(1,'241',1096.24),(2,'413',1138.42),(3,'1308',1140.54),(4,'773',1170.18),(5,'634',1187.73),
(6,'1144',1212.32),(7,'1153',1224.00),(8,'1232',1269.88),(9,'183',1303.35),(10,'815',1367.72);
CREATE TEMP TABLE ft ON COMMIT DROP AS
SELECT fin.*, p.id profile_id, e.id event_id FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN events e ON e.code='5000M-M';
DO $$ BEGIN
  IF (SELECT count(*) FROM ft) <> 10
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='5000M-M' AND (h.stage<>'FINAL' OR h.status<>'SCHEDULED'))
     OR (SELECT count(*) FROM ft JOIN heat_athletes ha ON ha.profile_id=ft.profile_id JOIN heats h ON h.id=ha.heat_id AND h.event_id=ft.event_id) <> 10
  THEN RAISE EXCEPTION 'vendor rows do not match'; END IF;
END $$;

UPDATE roll_call_entries rce SET status='REPORTED', reported_at=coalesce(rce.reported_at, now())
FROM roll_calls r, ft WHERE r.id=rce.roll_call_id AND r.event_id=ft.event_id AND r.stage='FINAL'
  AND rce.profile_id=ft.profile_id AND rce.status<>'REPORTED';
SELECT close_premade_heats((SELECT id FROM events WHERE code='5000M-M'), 'FINAL', :off::uuid, false) AS closed;
SELECT count(submit_track_result(ha.id, ft.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS results
FROM ft JOIN heats h ON h.event_id=ft.event_id AND h.stage='FINAL' JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=ft.profile_id;
UPDATE heats SET status='COMPLETED',
  call_room_close_note = call_room_close_note || ' Vendor final sheet gives the top 10 only.'
WHERE event_id=(SELECT id FROM events WHERE code='5000M-M') AND stage='FINAL';
SELECT allocate_event_points(e.id, (SELECT id FROM heats WHERE event_id=e.id AND stage='FINAL' ORDER BY heat_number LIMIT 1))->>'placers_awarded' AS placers
FROM events e WHERE e.code='5000M-M';

-- Checks
SELECT h.heat_number, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran, count(tr.*) times
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE h.event_id=(SELECT id FROM events WHERE code='5000M-M') GROUP BY 1,2 ORDER BY 1;
SELECT tp.place, tp.points, p.bid_number, c.code FROM team_points tp JOIN profiles p ON p.id=tp.profile_id
JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
WHERE tp.event_id=(SELECT id FROM events WHERE code='5000M-M') ORDER BY 1;
COMMIT;

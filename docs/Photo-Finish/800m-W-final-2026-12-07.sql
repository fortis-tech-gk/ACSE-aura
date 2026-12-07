-- 800m Women, 7 Dec 2026: vendor gave no heat-by-heat times, only the final of the 29 qualifiers
-- (Marudhu/Easyware sheet "Event #25 WOMENS 800m Run - FINALS", signed Final Result O.K.).
-- Heats: present on the roll call = ran (no time), not scanned = DNS, the 29 marked Q.
-- Final: the 29 with their times, then points.
\set ev '''ed0abb69-f36e-4164-9137-4887b1824cb6'''
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again

CREATE TEMP TABLE fin(pos int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
 (1,'2043',153.45),(2,'2530',166.12),(3,'2569',183.12),(4,'2587',200.00),(5,'2602',201.38),
 (6,'2431',201.45),(7,'2570',203.52),(8,'2334',206.54),(9,'2413',208.15),(10,'2119',209.92),
 (11,'2471',212.42),(12,'2428',213.14),(13,'2473',213.35),(14,'2526',220.56),(15,'2603',221.24),
 (16,'2454',224.69),(17,'2625',226.70),(18,'2592',227.00),(19,'2513',228.31),(20,'2003',233.86),
 (21,'2206',235.85),(22,'2127',238.87),(23,'2122',241.44),(24,'2327',248.26),(25,'2241',248.97),
 (26,'2595',253.44),(27,'2086',261.22),(28,'2322',264.83),(29,'2391',268.46);

-- 1. Close the roll call (present -> lane, not scanned -> DNS), heats go ON_TRACK
SELECT close_premade_heats(:ev::uuid, 'HEATS', :off::uuid, false) AS closed;

-- 2. Q for the 29 in their heat
UPDATE heat_athletes ha SET qualified_as = 'Q'
FROM heats h, profiles p, fin
WHERE h.id = ha.heat_id AND h.event_id = :ev::uuid AND h.stage = 'HEATS'
  AND p.id = ha.profile_id AND p.bid_number::text = fin.bib;

-- 3. Heats done
UPDATE heats SET status = 'COMPLETED',
  call_room_close_note = call_room_close_note || ' Heat times not given by the photo finish vendor: athletes who ran are listed without a time; the 29 qualifiers ran the final.'
WHERE event_id = :ev::uuid AND stage = 'HEATS';

-- 4. The final, lanes = finishing order
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
VALUES (:ev::uuid, '139b54b4-d8c5-4036-b4f5-f1f071122a10', 'FINAL', 1, 'ON_TRACK', now(), now(),
        'Entered from the photo finish vendor''s signed final result sheet (29 qualifiers).');
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, fin.pos, true, now()
FROM fin JOIN profiles p ON p.bid_number::text = fin.bib
JOIN heats h ON h.event_id = :ev::uuid AND h.stage = 'FINAL' AND h.heat_number = 1;

-- 5. Times
SELECT count(submit_track_result(ha.id, fin.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS times
FROM fin JOIN profiles p ON p.bid_number::text = fin.bib
JOIN heat_athletes ha ON ha.profile_id = p.id
JOIN heats h ON h.id = ha.heat_id AND h.event_id = :ev::uuid AND h.stage = 'FINAL';

-- 6. Final done + points
UPDATE heats SET status = 'COMPLETED' WHERE event_id = :ev::uuid AND stage = 'FINAL';
SELECT allocate_event_points(:ev::uuid, (SELECT id FROM heats WHERE event_id = :ev::uuid AND stage = 'FINAL'));

-- Checks
SELECT h.stage, count(*) entries, count(*) FILTER (WHERE ha.call_room_reported) ran,
       count(*) FILTER (WHERE ha.qualified_as='Q') q, count(tr.*) times
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE h.event_id=:ev::uuid GROUP BY 1;
SELECT tp.place, tp.points, p.bid_number, p.sslc_name, tr.time_seconds
FROM team_points tp JOIN profiles p ON p.id=tp.profile_id
JOIN heat_athletes ha ON ha.profile_id=p.id JOIN heats h ON h.id=ha.heat_id AND h.stage='FINAL' AND h.event_id=:ev::uuid
JOIN track_results tr ON tr.heat_athlete_id=ha.id
WHERE tp.event_id=:ev::uuid ORDER BY tp.place;
COMMIT;

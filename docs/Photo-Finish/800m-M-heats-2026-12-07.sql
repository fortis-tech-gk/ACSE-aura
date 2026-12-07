-- 800m Men, 7 Dec 2026: vendor (Marudhu/Easyware) ran 3 big heats, not our 18 start-list heats.
-- Replaces the 18 premade HEATS heats with the vendor's 3: finishers with times (lane = place),
-- SCR = DNS (call room inspection). Q = top 3 per heat, q = 3 fastest losers (vendor's final list).
-- FINAL = vendor's 12-man start list, premade SCHEDULED: the call room takes its roll call as usual.
-- Bib 755 Rehan Khan (KNSIT, 3:07.21 in heat 2) left out: not registered for 800m.
\set ev '''cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85'''
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE v(heat int, lane int, bib text, secs numeric) ON COMMIT DROP;
INSERT INTO v VALUES
(1,1,'409',129.97),
(1,2,'536',132.55),
(1,3,'774',133.86),
(1,4,'174',134.36),
(1,5,'1001',139.19),
(1,6,'723',140.35),
(1,7,'1145',140.38),
(1,8,'379',145.42),
(1,9,'816',148.79),
(1,10,'200',158.86),
(1,11,'133',158.89),
(1,12,'1171',160.21),
(1,13,'125',163.38),
(1,14,'1188',169.35),
(1,15,'522',171.67),
(1,16,'758',173.89),
(1,17,'932',174.17),
(1,18,'285',176.18),
(1,19,'199',176.8),
(1,20,'959',177.14),
(1,21,'1235',186.04),
(1,22,'943',NULL),
(1,23,'908',NULL),
(1,24,'671',NULL),
(1,25,'747',NULL),
(1,26,'768',NULL),
(1,27,'546',NULL),
(1,28,'1098',NULL),
(1,29,'834',NULL),
(1,30,'360',NULL),
(1,31,'845',NULL),
(1,32,'1022',NULL),
(1,33,'439',NULL),
(1,34,'577',NULL),
(1,35,'889',NULL),
(1,36,'474',NULL),
(1,37,'1249',NULL),
(1,38,'1212',NULL),
(1,39,'658',NULL),
(1,40,'1127',NULL),
(1,41,'333',NULL),
(1,42,'1376',NULL),
(1,43,'1230',NULL),
(1,44,'1109',NULL),
(1,45,'1262',NULL),
(1,46,'1297',NULL),
(1,47,'288',NULL),
(1,48,'627',NULL),
(1,49,'1358',NULL),
(1,50,'1194',NULL),
(2,1,'694',140.42),
(2,2,'741',141.53),
(2,3,'1083',144.07),
(2,4,'433',144.67),
(2,5,'976',145.75),
(2,6,'480',150.01),
(2,7,'1062',150.66),
(2,8,'1018',153.81),
(2,9,'1175',154.09),
(2,10,'1312',160.08),
(2,11,'1350',162.77),
(2,12,'600',162.81),
(2,13,'218',167.85),
(2,14,'1264',168.5),
(2,15,'414',177.28),
(2,16,'327',181.56),
(2,17,'840',186.95),
(2,18,'621',NULL),
(2,19,'680',NULL),
(2,20,'257',NULL),
(2,21,'1372',NULL),
(2,22,'662',NULL),
(2,23,'821',NULL),
(2,24,'1180',NULL),
(2,25,'263',NULL),
(2,26,'810',NULL),
(2,27,'514',NULL),
(2,28,'1048',NULL),
(2,29,'998',NULL),
(2,30,'869',NULL),
(2,31,'318',NULL),
(2,32,'616',NULL),
(2,33,'110',NULL),
(2,34,'1292',NULL),
(2,35,'1341',NULL),
(2,36,'701',NULL),
(2,37,'725',NULL),
(2,38,'927',NULL),
(2,39,'1079',NULL),
(2,40,'513',NULL),
(2,41,'314',NULL),
(2,42,'343',NULL),
(2,43,'1164',NULL),
(2,44,'1241',NULL),
(2,45,'271',NULL),
(2,46,'208',NULL),
(2,47,'355',NULL),
(3,1,'1151',131.74),
(3,2,'987',131.81),
(3,3,'1381',132.01),
(3,4,'407',132.09),
(3,5,'1283',135.51),
(3,6,'771',143.39),
(3,7,'240',145.74),
(3,8,'445',146.22),
(3,9,'322',146.37),
(3,10,'1258',146.49),
(3,11,'394',150.41),
(3,12,'135',152.1),
(3,13,'938',154.82),
(3,14,'282',155.38),
(3,15,'1224',155.87),
(3,16,'872',157.26),
(3,17,'1114',157.41),
(3,18,'1219',159.92),
(3,19,'203',160.26),
(3,20,'1052',185.54),
(3,21,'401',NULL),
(3,22,'295',NULL),
(3,23,'411',NULL),
(3,24,'465',NULL),
(3,25,'269',NULL),
(3,26,'547',NULL),
(3,27,'1139',NULL),
(3,28,'1141',NULL),
(3,29,'829',NULL),
(3,30,'751',NULL),
(3,31,'586',NULL),
(3,32,'130',NULL),
(3,33,'718',NULL),
(3,34,'1397',NULL),
(3,35,'811',NULL),
(3,36,'668',NULL),
(3,37,'1065',NULL),
(3,38,'167',NULL),
(3,39,'123',NULL),
(3,40,'1394',NULL),
(3,41,'145',NULL),
(3,42,'370',NULL),
(3,43,'699',NULL),
(3,44,'1119',NULL),
(3,45,'1343',NULL),
(3,46,'752',NULL),
(3,47,'1319',NULL);
CREATE TEMP TABLE fq(lane int, bib text, mark text) ON COMMIT DROP;
INSERT INTO fq VALUES (1,'409','Q'), (2,'1151','Q'), (3,'987','Q'), (4,'1381','Q'), (5,'407','q'), (6,'536','Q'), (7,'774','Q'), (8,'174','q'), (9,'1283','q'), (10,'694','Q'), (11,'741','Q'), (12,'1083','Q');

-- every vendor bib must be one of our 144 entries, and all 144 covered
DO $$ BEGIN
  IF (SELECT count(*) FROM v JOIN profiles p ON p.bid_number::text=v.bib
        JOIN heat_athletes ha ON ha.profile_id=p.id JOIN heats h ON h.id=ha.heat_id
        WHERE h.event_id='cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage='HEATS') <> 144
     OR (SELECT count(*) FROM v) <> 144 THEN RAISE EXCEPTION 'bib list does not match the 144 entries'; END IF;
END $$;

DELETE FROM heats WHERE event_id=:ev::uuid AND stage='HEATS' AND premade AND status='SCHEDULED';

INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, premade, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT :ev::uuid, 'bc32bafb-fdfe-42c2-bf4a-0fdef818e3cd', 'HEATS', n, 'ON_TRACK', true, now(), now(),
  'Photo finish vendor ran 3 heats (not the 18 on the start list). Entered from the vendor''s heat result sheet: SCR = DNS.'
FROM generate_series(1,3) n;

INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at, qualified_as)
SELECT h.id, p.id, v.lane, v.secs IS NOT NULL, CASE WHEN v.secs IS NOT NULL THEN now() END, fq.mark
FROM v JOIN profiles p ON p.bid_number::text=v.bib
JOIN heats h ON h.event_id=:ev::uuid AND h.stage='HEATS' AND h.heat_number=v.heat
LEFT JOIN fq ON fq.bib=v.bib;

INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes)
SELECT ha.id, :off::uuid, 'DNS', 'SCR on the photo finish heat result sheet.'
FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id
WHERE h.event_id=:ev::uuid AND h.stage='HEATS' AND NOT ha.call_room_reported;

SELECT count(submit_track_result(ha.id, v.secs, NULL, NULL, 'FINISHED', '', :off::uuid)) AS times
FROM v JOIN profiles p ON p.bid_number::text=v.bib
JOIN heat_athletes ha ON ha.profile_id=p.id
JOIN heats h ON h.id=ha.heat_id AND h.event_id=:ev::uuid AND h.stage='HEATS'
WHERE v.secs IS NOT NULL;

UPDATE heats SET status='COMPLETED' WHERE event_id=:ev::uuid AND stage='HEATS';
UPDATE roll_calls SET status='DRAWN', drawn_at=now(), drawn_by=:off::uuid, num_heats=3 WHERE event_id=:ev::uuid AND stage='HEATS';

-- Final start list (premade, waits for its roll call)
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, premade)
VALUES (:ev::uuid, 'cdd240f3-5a82-47f6-ad35-2e723b601e0b', 'FINAL', 1, 'SCHEDULED', true);
INSERT INTO heat_athletes (heat_id, profile_id, lane_number)
SELECT h.id, p.id, fq.lane FROM fq JOIN profiles p ON p.bid_number::text=fq.bib
JOIN heats h ON h.event_id=:ev::uuid AND h.stage='FINAL';

-- Checks
SELECT h.stage, h.heat_number, h.status, count(*) entries, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) times, count(i.*) dns, string_agg(ha.qualified_as,'' ORDER BY ha.lane_number) qmarks
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id
LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id
WHERE h.event_id=:ev::uuid GROUP BY 1,2,3 ORDER BY 1 DESC,2;
SELECT ha.lane_number, p.bid_number, p.sslc_name, (SELECT x.qualified_as||' h'||hh.heat_number||' '||tr.time_seconds FROM heat_athletes x JOIN heats hh ON hh.id=x.heat_id AND hh.stage='HEATS' AND hh.event_id=:ev::uuid JOIN track_results tr ON tr.heat_athlete_id=x.id WHERE x.profile_id=p.id) heat
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
WHERE h.event_id=:ev::uuid AND h.stage='FINAL' ORDER BY 1;
COMMIT;

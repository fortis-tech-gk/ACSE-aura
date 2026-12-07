-- Day 1 (7 Dec 2026) from the photo finish vendor's sheets:
--  * 4x100m Men heats (9) + semi-final lanes (3 x 8). Teams matched by college (vendor team numbers
--    are not ours). RVCE ran in heat 7 (our start list had it in heat 9). Q = top 2 per heat, q = 6 fastest.
--  * 400m Hurdles Men heats (4). Final qualifiers not given yet.
--  * 800m Men final: made a normal later-round heat (on track, all reported) like /admin/photo-finish does;
--    a premade SCHEDULED later round can never get a roll call (open_roll_call is first round only).
-- Heats: ran (time or DNF) = reported; DNS = call room inspection DNS. Semis: no scan, DNS comes from the vendor result.
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE rel(heat int, code text, st text, secs numeric, q text) ON COMMIT DROP;
INSERT INTO rel VALUES
(1,'MITE','FINISHED',49.75,'Q'),
(1,'SJCIT','FINISHED',49.85,'Q'),
(1,'SVIT','FINISHED',50.22,'q'),
(1,'MITM','FINISHED',50.53,'q'),
(1,'ADIT','FINISHED',51.75,NULL),
(1,'STJIT','FINISHED',54.48,NULL),
(1,'SIT','DNS',NULL,NULL),
(1,'TOCE','DNS',NULL,NULL),
(2,'SJBIT','FINISHED',48.88,'Q'),
(2,'BEC','FINISHED',50.35,'Q'),
(2,'MRIT','FINISHED',51.41,NULL),
(2,'MITT','FINISHED',51.81,NULL),
(2,'TJIT','FINISHED',55.72,NULL),
(2,'RBYMEC','FINISHED',56.39,NULL),
(2,'RIT','DNS',NULL,NULL),
(2,'CMRIT','DNS',NULL,NULL),
(3,'VTU','FINISHED',47.43,'Q'),
(3,'PESITM','FINISHED',48.30,'Q'),
(3,'VVCE','FINISHED',48.80,'q'),
(3,'HKBKCE','FINISHED',53.21,NULL),
(3,'SESIT','FINISHED',57.00,NULL),
(3,'AITM','FINISHED',57.72,NULL),
(3,'CANEC','DNS',NULL,NULL),
(3,'VVIET','DNS',NULL,NULL),
(4,'RNSIT','FINISHED',48.20,'Q'),
(4,'HNNCE','FINISHED',50.94,'Q'),
(4,'AGMRCET','FINISHED',51.29,NULL),
(4,'RRCE','FINISHED',51.69,NULL),
(4,'JCET','FINISHED',52.16,NULL),
(4,'JSSATE','DNS',NULL,NULL),
(4,'GCE','DNS',NULL,NULL),
(4,'BEIT','DNS',NULL,NULL),
(5,'MSRIT','FINISHED',47.14,'Q'),
(5,'NHCE','FINISHED',47.52,'Q'),
(5,'BIT','FINISHED',50.60,NULL),
(5,'GECCHAL','FINISHED',54.76,NULL),
(5,'HIT','FINISHED',57.78,NULL),
(5,'BAHCE','FINISHED',60.27,NULL),
(5,'AIEMS','DNF',NULL,NULL),
(5,'GAT','DNS',NULL,NULL),
(6,'SDMIT','FINISHED',47.80,'Q'),
(6,'GCEM','FINISHED',50.04,'Q'),
(6,'CEC','FINISHED',53.01,NULL),
(6,'SKIT','FINISHED',54.17,NULL),
(6,'NCE','FINISHED',57.37,NULL),
(6,'SJMIT','FINISHED',57.52,NULL),
(6,'MVJCE','DNS',NULL,NULL),
(6,'CITKR','DNS',NULL,NULL),
(7,'SCEM','FINISHED',47.87,'Q'),
(7,'RVCE','FINISHED',49.36,'Q'),
(7,'ATME','FINISHED',50.36,'q'),
(7,'SAIT','FINISHED',51.08,NULL),
(7,'MCE','FINISHED',52.66,NULL),
(7,'GNDEC','FINISHED',53.74,NULL),
(7,'BHIT','FINISHED',54.24,NULL),
(7,'GECRAMA','DNS',NULL,NULL),
(8,'DRAIT','FINISHED',51.83,'Q'),
(8,'DBIT','FINISHED',52.13,'Q'),
(8,'EWCE','FINISHED',53.11,NULL),
(8,'VKIT','FINISHED',55.63,NULL),
(8,'ACSCE','FINISHED',55.96,NULL),
(8,'RVCA','DNS',NULL,NULL),
(8,'NIE','DNS',NULL,NULL),
(9,'SJEC','FINISHED',46.21,'Q'),
(9,'AIET','FINISHED',48.03,'Q'),
(9,'BMSCE','FINISHED',49.07,'q'),
(9,'BMSITM','FINISHED',49.74,'q'),
(9,'PESCE','FINISHED',53.36,NULL),
(9,'SVCE','FINISHED',54.50,NULL),
(9,'VTUPGB','FINISHED',58.41,NULL);
CREATE TEMP TABLE h4(heat int, bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO h4 VALUES
(1,'1156','FINISHED',69.46),
(1,'943','FINISHED',70.23),
(1,'1026','FINISHED',78.09),
(1,'860','FINISHED',82.36),
(1,'584','FINISHED',92.43),
(1,'256','DNS',NULL),
(1,'1046','DNS',NULL),
(1,'1370','DNS',NULL),
(2,'1154','FINISHED',66.63),
(2,'508','FINISHED',67.94),
(2,'1245','FINISHED',78.13),
(2,'328','FINISHED',84.62),
(2,'468','DNS',NULL),
(2,'481','DNS',NULL),
(2,'1374','DNS',NULL),
(2,'377','DNS',NULL),
(3,'1267','FINISHED',68.7),
(3,'1082','FINISHED',77.24),
(3,'590','DNF',NULL),
(3,'1021','DNF',NULL),
(3,'419','DNS',NULL),
(3,'182','DNS',NULL),
(4,'502','FINISHED',70.97),
(4,'997','FINISHED',71.68),
(4,'1246','FINISHED',75.74),
(4,'1043','DNS',NULL),
(4,'178','DNS',NULL),
(4,'843','DNS',NULL),
(4,'442','DNS',NULL);
CREATE TEMP TABLE sf(heat int, lane int, code text) ON COMMIT DROP;
INSERT INTO sf VALUES
(1,1,'DBIT'),
(1,2,'BEC'),
(1,3,'RVCE'),
(1,4,'SJEC'),
(1,5,'SCEM'),
(1,6,'AIET'),
(1,7,'BMSCE'),
(1,8,'SVIT'),
(2,1,'DRAIT'),
(2,2,'ATME'),
(2,3,'BMSITM'),
(2,4,'MSRIT'),
(2,5,'SDMIT'),
(2,6,'RNSIT'),
(2,7,'SJBIT'),
(2,8,'GCEM'),
(3,1,'HNNCE'),
(3,2,'MITM'),
(3,3,'MITE'),
(3,4,'VTU'),
(3,5,'NHCE'),
(3,6,'PESITM'),
(3,7,'VVCE'),
(3,8,'SJCIT');

-- entry id per vendor row (team by college code; hurdler by bib); vendor heat must equal ours, RVCE moved first
UPDATE heat_athletes ha SET heat_id = (SELECT id FROM heats WHERE event_id=(SELECT id FROM events WHERE code='4X100M-M') AND stage='HEATS' AND heat_number=7), lane_number = 1
FROM relay_teams rt JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id
WHERE rt.id=ha.relay_team_id AND c.code='RVCE' AND rt.event_id=(SELECT id FROM events WHERE code='4X100M-M')
  AND ha.heat_id=(SELECT id FROM heats WHERE event_id=(SELECT id FROM events WHERE code='4X100M-M') AND stage='HEATS' AND heat_number=9);

CREATE TEMP TABLE ent ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, e.code ev, rel.st, rel.secs, rel.q
FROM rel JOIN events e ON e.code='4X100M-M'
JOIN relay_teams rt ON rt.event_id=e.id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code=rel.code
JOIN heats h ON h.event_id=e.id AND h.stage='HEATS' AND h.heat_number=rel.heat
JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.relay_team_id=rt.id
UNION ALL
SELECT ha.id, h.id, e.code, h4.st, h4.secs, NULL
FROM h4 JOIN events e ON e.code='400H-M' JOIN profiles p ON p.bid_number::text=h4.bib
JOIN heats h ON h.event_id=e.id AND h.stage='HEATS' AND h.heat_number=h4.heat
JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.profile_id=p.id;

DO $$ BEGIN
  IF (SELECT count(*) FROM ent WHERE ev='4X100M-M') <> 70 OR (SELECT count(*) FROM ent WHERE ev='400H-M') <> 29
     OR (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
         WHERE e.code IN ('4X100M-M','400H-M') AND h.stage='HEATS') <> 99
  THEN RAISE EXCEPTION 'vendor rows do not match our heats'; END IF;
END $$;

UPDATE heat_athletes ha SET call_room_reported = (ent.st <> 'DNS'), call_room_reported_at = CASE WHEN ent.st <> 'DNS' THEN now() END, qualified_as = ent.q
FROM ent WHERE ent.ha_id = ha.id;
INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes)
SELECT ha_id, '1142860d-facf-42ce-9c99-12a526a0f7c8', 'DNS', 'DNS on the photo finish heat result sheet.' FROM ent WHERE st='DNS';
UPDATE heats SET status='ON_TRACK', call_room_opened_at=now(), call_room_closed_at=now(),
  call_room_close_note='Entered from the photo finish vendor''s heat result sheet (who ran, times, DNS).'
WHERE id IN (SELECT heat_id FROM ent);
SELECT count(submit_track_result(ha_id, secs, NULL, NULL, st, '', '1142860d-facf-42ce-9c99-12a526a0f7c8')) AS results FROM ent WHERE st <> 'DNS';
UPDATE heats SET status='COMPLETED' WHERE id IN (SELECT heat_id FROM ent);
UPDATE roll_calls rc SET status='DRAWN', drawn_at=now(), drawn_by='1142860d-facf-42ce-9c99-12a526a0f7c8',
  num_heats=(SELECT count(*) FROM heats h WHERE h.event_id=rc.event_id AND h.stage='HEATS')
WHERE rc.stage='HEATS' AND rc.event_id IN (SELECT id FROM events WHERE code IN ('4X100M-M','400H-M'));

-- 4x100m Men semi-finals: like /admin/photo-finish (on track, everyone reported, no scan)
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, 'fb8ef890-370e-43fa-9e0b-2964150ee5fe', 'SEMI_FINAL', n, 'ON_TRACK', now(), now(),
  'Manual photo finish mode: lanes from the vendor''s semi-final start list.'
FROM events e, generate_series(1,3) n WHERE e.code='4X100M-M';
INSERT INTO heat_athletes (heat_id, relay_team_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, rt.id, sf.lane, true, now()
FROM sf JOIN events e ON e.code='4X100M-M'
JOIN relay_teams rt ON rt.event_id=e.id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code=sf.code
JOIN heats h ON h.event_id=e.id AND h.stage='SEMI_FINAL' AND h.heat_number=sf.heat;

-- 800m Men final: normal later-round heat
UPDATE heat_athletes ha SET call_room_reported=true, call_room_reported_at=now()
FROM heats h WHERE h.id=ha.heat_id AND h.event_id='cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage='FINAL';
UPDATE heats SET premade=false, status='ON_TRACK', call_room_opened_at=now(), call_room_closed_at=now(),
  call_room_close_note='Manual photo finish mode: lanes from the vendor''s final start list.'
WHERE event_id='cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND stage='FINAL';

-- Checks
SELECT e.code, h.stage, h.heat_number hn, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) FILTER (WHERE tr.status='FINISHED') times, count(tr.*) FILTER (WHERE tr.status='DNF') dnf, count(i.*) dns,
  coalesce(string_agg(ha.qualified_as,'' ORDER BY ha.lane_number),'') q
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id
WHERE e.code IN ('4X100M-M','400H-M','800M-M') AND h.stage<>'HEATS' OR (e.code IN ('4X100M-M','400H-M') AND h.stage='HEATS')
GROUP BY 1,2,3,4 ORDER BY 1,2 DESC,3;
COMMIT;

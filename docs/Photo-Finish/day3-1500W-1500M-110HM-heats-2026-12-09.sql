-- Day 3 (9 Dec 2026) from the photo finish vendor's sheets (Downloads, 9 Dec):
--  * 1500m Women (2 heats), 1500m Men (5), 110m Hurdles Men (5): who ran, times, DNF. The vendor sheet wins
--    over the roll call scans (SCR = DNS). 1500m W 2569 is on the sheet (SCR) but not in our heats: ignored.
--    1500m M 998 ARVINDH C has no bib on the sheet (SCR) = DNS.
--  * Finals from the vendor's "Q for final" lists: 1500m W top 6 per heat (12), 1500m M top 4 per heat (20),
--    110mH M heat winners Q + 623, 508, 1158 q (8). Lane/start position = the vendor's order. Made like
--    /admin/photo-finish (premade=false, ON_TRACK, everyone reported). 110mH M has no semi-final.
--  * 110mH Men final moved to 15:30 (call room 15:00), user, 9 Dec.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 9 Dec 2026, do not run again
CREATE TEMP TABLE vh(ev text, heat int, bib text, st text, secs numeric, q text) ON COMMIT DROP;
INSERT INTO vh VALUES
('1500M-W',1,'2530','FINISHED',376.89,'Q'),
('1500M-W',1,'2452','FINISHED',392.53,'Q'),
('1500M-W',1,'2622','FINISHED',419.6,'Q'),
('1500M-W',1,'2438','FINISHED',433.81,'Q'),
('1500M-W',1,'2119','FINISHED',436.42,'Q'),
('1500M-W',1,'2588','FINISHED',457.11,'Q'),
('1500M-W',1,'2077','FINISHED',467.07,NULL),
('1500M-W',1,'2429','FINISHED',467.11,NULL),
('1500M-W',1,'2101','FINISHED',468.89,NULL),
('1500M-W',1,'2596','FINISHED',492.37,NULL),
('1500M-W',1,'2206','FINISHED',510.71,NULL),
('1500M-W',2,'2043','FINISHED',361.42,'Q'),
('1500M-W',2,'2536','FINISHED',378.65,'Q'),
('1500M-W',2,'2252','FINISHED',399.69,'Q'),
('1500M-W',2,'2331','FINISHED',401.54,'Q'),
('1500M-W',2,'2577','FINISHED',417.11,'Q'),
('1500M-W',2,'2570','FINISHED',419.58,'Q'),
('1500M-W',2,'2587','FINISHED',429.69,NULL),
('1500M-W',2,'2603','FINISHED',455.78,NULL),
('1500M-W',2,'2450','FINISHED',460.42,NULL),
('1500M-W',2,'2072','FINISHED',513.85,NULL),
('1500M-W',2,'2472','FINISHED',528.86,NULL),
('1500M-W',2,'2113','FINISHED',533.66,NULL),
('1500M-W',2,'2152','FINISHED',563.7,NULL),
('1500M-M',1,'409','FINISHED',278.39,'Q'),
('1500M-M',1,'500','FINISHED',301.42,'Q'),
('1500M-M',1,'141','FINISHED',314.4,'Q'),
('1500M-M',1,'1161','FINISHED',325.01,'Q'),
('1500M-M',1,'472','FINISHED',329.97,NULL),
('1500M-M',1,'1192','FINISHED',340.64,NULL),
('1500M-M',1,'1009','FINISHED',344.1,NULL),
('1500M-M',1,'824','FINISHED',357.64,NULL),
('1500M-M',1,'1098','FINISHED',378.0,NULL),
('1500M-M',1,'856','FINISHED',414.7,NULL),
('1500M-M',2,'174','FINISHED',297.09,'Q'),
('1500M-M',2,'830','FINISHED',307.31,'Q'),
('1500M-M',2,'352','FINISHED',310.05,'Q'),
('1500M-M',2,'766','FINISHED',310.97,'Q'),
('1500M-M',2,'1114','FINISHED',315.94,NULL),
('1500M-M',2,'741','FINISHED',316.21,NULL),
('1500M-M',2,'1232','FINISHED',326.68,NULL),
('1500M-M',2,'322','FINISHED',334.9,NULL),
('1500M-M',2,'134','FINISHED',350.98,NULL),
('1500M-M',2,'1353','FINISHED',350.99,NULL),
('1500M-M',2,'799','FINISHED',374.55,NULL),
('1500M-M',3,'774','FINISHED',304.64,'Q'),
('1500M-M',3,'561','FINISHED',314.07,'Q'),
('1500M-M',3,'978','FINISHED',316.03,'Q'),
('1500M-M',3,'240','FINISHED',316.91,'Q'),
('1500M-M',3,'497','FINISHED',323.57,NULL),
('1500M-M',3,'244','FINISHED',347.54,NULL),
('1500M-M',3,'485','FINISHED',356.96,NULL),
('1500M-M',3,'1303','FINISHED',364.43,NULL),
('1500M-M',3,'285','FINISHED',364.76,NULL),
('1500M-M',3,'1048','FINISHED',373.55,NULL),
('1500M-M',3,'1217','FINISHED',383.48,NULL),
('1500M-M',3,'1237','FINISHED',400.58,NULL),
('1500M-M',3,'651','FINISHED',425.28,NULL),
('1500M-M',4,'536','FINISHED',294.07,'Q'),
('1500M-M',4,'1110','FINISHED',314.53,'Q'),
('1500M-M',4,'208','FINISHED',318.2,'Q'),
('1500M-M',4,'216','FINISHED',319.95,'Q'),
('1500M-M',4,'1212','FINISHED',323.12,NULL),
('1500M-M',4,'1286','FINISHED',329.99,NULL),
('1500M-M',4,'156','FINISHED',330.53,NULL),
('1500M-M',4,'198','FINISHED',353.18,NULL),
('1500M-M',4,'110','FINISHED',361.48,NULL),
('1500M-M',4,'265','FINISHED',365.73,NULL),
('1500M-M',4,'751','FINISHED',381.83,NULL),
('1500M-M',4,'762','FINISHED',383.89,NULL),
('1500M-M',4,'1299','FINISHED',403.62,NULL),
('1500M-M',5,'209','FINISHED',300.14,'Q'),
('1500M-M',5,'987','FINISHED',305.56,'Q'),
('1500M-M',5,'1377','FINISHED',312.75,'Q'),
('1500M-M',5,'814','FINISHED',314.22,'Q'),
('1500M-M',5,'929','FINISHED',323.92,NULL),
('1500M-M',5,'637','FINISHED',330.87,NULL),
('1500M-M',5,'149','FINISHED',337.3,NULL),
('1500M-M',5,'383','FINISHED',350.26,NULL),
('1500M-M',5,'1314','FINISHED',350.3,NULL),
('1500M-M',5,'949','FINISHED',354.81,NULL),
('1500M-M',5,'866','FINISHED',364.52,NULL),
('1500M-M',5,'374','FINISHED',365.68,NULL),
('1500M-M',5,'419','FINISHED',387.36,NULL),
('1500M-M',5,'1174','FINISHED',396.82,NULL),
('1500M-M',5,'689','FINISHED',447.44,NULL),
('110H-M',1,'604','FINISHED',20.78,'Q'),
('110H-M',1,'683','FINISHED',20.98,NULL),
('110H-M',1,'256','FINISHED',21.39,NULL),
('110H-M',2,'232','FINISHED',19.38,'Q'),
('110H-M',2,'1270','FINISHED',20.52,NULL),
('110H-M',2,'839','FINISHED',21.97,NULL),
('110H-M',2,'812','FINISHED',24.11,NULL),
('110H-M',2,'696','FINISHED',26.69,NULL),
('110H-M',3,'979','FINISHED',18.46,'Q'),
('110H-M',3,'623','FINISHED',18.54,'q'),
('110H-M',3,'508','FINISHED',19.2,'q'),
('110H-M',3,'1158','FINISHED',19.53,'q'),
('110H-M',3,'262','FINISHED',24.66,NULL),
('110H-M',3,'989','DNF',NULL,NULL),
('110H-M',4,'1105','FINISHED',21.11,'Q'),
('110H-M',4,'1007','FINISHED',23.11,NULL),
('110H-M',5,'1154','FINISHED',18.62,'Q'),
('110H-M',5,'1216','FINISHED',19.95,NULL),
('110H-M',5,'1099','FINISHED',21.9,NULL),
('110H-M',5,'483','FINISHED',24.36,NULL),
('110H-M',5,'1247','DNF',NULL,NULL);
CREATE TEMP TABLE vf(ev text, lane int, bib text) ON COMMIT DROP;
INSERT INTO vf VALUES
('1500M-W',1,'2043'),
('1500M-W',2,'2530'),
('1500M-W',3,'2536'),
('1500M-W',4,'2452'),
('1500M-W',5,'2252'),
('1500M-W',6,'2331'),
('1500M-W',7,'2577'),
('1500M-W',8,'2570'),
('1500M-W',9,'2622'),
('1500M-W',10,'2438'),
('1500M-W',11,'2119'),
('1500M-W',12,'2588'),
('1500M-M',1,'409'),
('1500M-M',2,'536'),
('1500M-M',3,'174'),
('1500M-M',4,'209'),
('1500M-M',5,'500'),
('1500M-M',6,'774'),
('1500M-M',7,'987'),
('1500M-M',8,'830'),
('1500M-M',9,'352'),
('1500M-M',10,'766'),
('1500M-M',11,'1377'),
('1500M-M',12,'561'),
('1500M-M',13,'814'),
('1500M-M',14,'141'),
('1500M-M',15,'1110'),
('1500M-M',16,'978'),
('1500M-M',17,'240'),
('1500M-M',18,'208'),
('1500M-M',19,'216'),
('1500M-M',20,'1161'),
('110H-M',1,'1158'),
('110H-M',2,'623'),
('110H-M',3,'979'),
('110H-M',4,'1154'),
('110H-M',5,'232'),
('110H-M',6,'604'),
('110H-M',7,'1105'),
('110H-M',8,'508');

-- every heat entry of the three events, with the vendor row (none = DNS)
CREATE TEMP TABLE ent ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, e.code ev, coalesce(vh.st,'DNS') st, vh.secs, vh.q, vh.bib
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='HEATS'
JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
LEFT JOIN vh ON vh.ev=e.code AND vh.bib=p.bid_number::text AND vh.heat=h.heat_number
WHERE e.code IN ('1500M-W','1500M-M','110H-M');

DO $$ BEGIN
  IF (SELECT count(*) FROM ent) <> 246 OR (SELECT count(*) FROM ent WHERE bib IS NOT NULL) <> (SELECT count(*) FROM vh)
     OR (SELECT count(*) FROM ent WHERE q IS NOT NULL) <> 40 OR (SELECT count(*) FROM vf) <> 40
     OR EXISTS (SELECT 1 FROM vf LEFT JOIN vh ON vh.ev=vf.ev AND vh.bib=vf.bib AND vh.q IS NOT NULL WHERE vh.bib IS NULL)
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code IN ('1500M-W','1500M-M','110H-M') AND (h.stage<>'HEATS' OR h.status<>'SCHEDULED'))
  THEN RAISE EXCEPTION 'vendor rows do not match our heats'; END IF;
END $$;

UPDATE heat_athletes ha SET call_room_reported = (ent.st <> 'DNS'), call_room_reported_at = CASE WHEN ent.st <> 'DNS' THEN now() END, qualified_as = ent.q
FROM ent WHERE ent.ha_id = ha.id;
INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes)
SELECT ha_id, :off::uuid, 'DNS', 'DNS on the photo finish heat result sheet.' FROM ent WHERE st='DNS';
UPDATE heats SET status='ON_TRACK', call_room_opened_at=now(), call_room_closed_at=now(),
  call_room_close_note='Entered from the photo finish vendor''s heat result sheet (who ran, times, DNS).'
WHERE id IN (SELECT heat_id FROM ent);
SELECT count(submit_track_result(ha_id, secs, NULL, NULL, st, '', :off::uuid)) AS results FROM ent WHERE st <> 'DNS';
UPDATE heats SET status='COMPLETED' WHERE id IN (SELECT heat_id FROM ent);
UPDATE roll_call_entries x SET status = CASE WHEN ent.st='DNS' THEN 'DNS' ELSE 'REPORTED' END,
  reported_at = CASE WHEN ent.st='DNS' THEN NULL ELSE coalesce(x.reported_at, now()) END
FROM ent JOIN heat_athletes ha ON ha.id=ent.ha_id, roll_calls rc JOIN events e ON e.id=rc.event_id
WHERE x.roll_call_id=rc.id AND rc.stage='HEATS' AND e.code=ent.ev AND x.profile_id=ha.profile_id;
UPDATE roll_calls rc SET status='DRAWN', drawn_at=now(), drawn_by=:off::uuid,
  num_heats=(SELECT count(*) FROM heats h WHERE h.event_id=rc.event_id AND h.stage='HEATS')
WHERE rc.stage='HEATS' AND rc.event_id IN (SELECT id FROM events WHERE code IN ('1500M-W','1500M-M','110H-M'));

-- finals
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Manual photo finish mode: start list from the vendor''s qualifiers for final.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code IN ('1500M-W','1500M-M','110H-M');
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, vf.lane, true, now()
FROM vf JOIN events e ON e.code=vf.ev JOIN heats h ON h.event_id=e.id AND h.stage='FINAL'
JOIN profiles p ON p.bid_number::text=vf.bib;
DO $$ BEGIN
  IF (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
      WHERE e.code IN ('1500M-W','1500M-M','110H-M') AND h.stage='FINAL') <> 40
  THEN RAISE EXCEPTION 'final lanes'; END IF;
END $$;

-- 110mH Men final at 15:30
UPDATE schedule_items SET scheduled_time='15:30', call_room_time='15:00'
WHERE id='226ef894-6261-4d86-a6d0-5d43d450ffd3' AND stage='FINAL'
  AND event_id=(SELECT id FROM events WHERE code='110H-M');

-- Checks
SELECT e.code, h.stage, h.heat_number hn, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) FILTER (WHERE tr.status='FINISHED') times, count(tr.*) FILTER (WHERE tr.status IN ('DNF','DQ')) dnf,
  count(i.*) dns, coalesce(string_agg(ha.qualified_as,''),'') q
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id AND i.reported_status='DNS'
WHERE e.code IN ('1500M-W','1500M-M','110H-M') GROUP BY 1,2,3,4 ORDER BY 1,2 DESC,3;
SELECT e.code, si.stage, si.scheduled_time, si.call_room_time FROM schedule_items si JOIN events e ON e.id=si.event_id
WHERE e.code='110H-M' ORDER BY 3;
COMMIT;

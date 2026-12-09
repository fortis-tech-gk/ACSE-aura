-- Day 3 (9 Dec 2026), from the photo finish vendor's sheets (Downloads, 9 Dec):
--  * 400m Men semi-finals (3 heats, all 24 finished) and 400m Women semi-finals (3 heats: DNF 2556,
--    DNS 2445 + 2050). Runners and lanes were already in our semis (vendor's start list); every bib matches.
--  * Finals from the vendor's "Q for final" lists, lane = the vendor's order. Qualifiers: heat top 2 = Q,
--    the other two = q (Men 1345, 1040; Women 2106, 2331 — the vendor took 2331 over 2003, both 1:17.44).
--    Made like /admin/photo-finish (premade=false, ON_TRACK, everyone reported), at the scheduled final slots
--    (400m M 16:40, 400m W 16:45).
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 9 Dec 2026, do not run again
CREATE TEMP TABLE sem(ev text, heat int, bib text, st text, secs numeric, q text) ON COMMIT DROP;
INSERT INTO sem VALUES
('400M-M',1,'1378','FINISHED',52.90,'Q'),
('400M-M',1,'1151','FINISHED',53.11,'Q'),
('400M-M',1,'1345','FINISHED',53.87,'q'),
('400M-M',1,'1305','FINISHED',57.05,NULL),
('400M-M',1,'172','FINISHED',57.38,NULL),
('400M-M',1,'1277','FINISHED',57.91,NULL),
('400M-M',1,'981','FINISHED',57.92,NULL),
('400M-M',1,'1275','FINISHED',60.26,NULL),
('400M-M',2,'502','FINISHED',54.25,'Q'),
('400M-M',2,'831','FINISHED',54.50,'Q'),
('400M-M',2,'1040','FINISHED',55.38,'q'),
('400M-M',2,'983','FINISHED',56.45,NULL),
('400M-M',2,'1389','FINISHED',57.90,NULL),
('400M-M',2,'379','FINISHED',58.11,NULL),
('400M-M',2,'1145','FINISHED',58.13,NULL),
('400M-M',2,'685','FINISHED',63.54,NULL),
('400M-M',3,'965','FINISHED',54.02,'Q'),
('400M-M',3,'332','FINISHED',54.08,'Q'),
('400M-M',3,'825','FINISHED',55.45,NULL),
('400M-M',3,'1356','FINISHED',56.75,NULL),
('400M-M',3,'220','FINISHED',57.19,NULL),
('400M-M',3,'1267','FINISHED',57.26,NULL),
('400M-M',3,'407','FINISHED',57.57,NULL),
('400M-M',3,'243','FINISHED',58.89,NULL),
('400M-W',1,'2485','FINISHED',73.57,'Q'),
('400M-W',1,'2229','FINISHED',75.00,'Q'),
('400M-W',1,'2106','FINISHED',75.54,'q'),
('400M-W',1,'2501','FINISHED',80.63,NULL),
('400M-W',1,'2428','FINISHED',82.55,NULL),
('400M-W',1,'2413','FINISHED',85.72,NULL),
('400M-W',1,'2556','DNF',NULL,NULL),
('400M-W',1,'2445','DNS',NULL,NULL),
('400M-W',2,'2063','FINISHED',72.56,'Q'),
('400M-W',2,'2576','FINISHED',74.24,'Q'),
('400M-W',2,'2003','FINISHED',77.44,NULL),
('400M-W',2,'2524','FINISHED',78.29,NULL),
('400M-W',2,'2453','FINISHED',81.72,NULL),
('400M-W',2,'2251','FINISHED',84.61,NULL),
('400M-W',2,'2431','FINISHED',89.32,NULL),
('400M-W',2,'2274','FINISHED',91.38,NULL),
('400M-W',3,'2578','FINISHED',71.81,'Q'),
('400M-W',3,'2585','FINISHED',72.39,'Q'),
('400M-W',3,'2331','FINISHED',77.44,'q'),
('400M-W',3,'2334','FINISHED',81.09,NULL),
('400M-W',3,'2627','FINISHED',82.63,NULL),
('400M-W',3,'2103','FINISHED',87.71,NULL),
('400M-W',3,'2526','FINISHED',90.04,NULL),
('400M-W',3,'2050','DNS',NULL,NULL);
CREATE TEMP TABLE vf(ev text, lane int, bib text) ON COMMIT DROP;
INSERT INTO vf VALUES
('400M-M',1,'1040'),('400M-M',2,'1345'),('400M-M',3,'332'),('400M-M',4,'1378'),
('400M-M',5,'965'),('400M-M',6,'502'),('400M-M',7,'1151'),('400M-M',8,'831'),
('400M-W',1,'2331'),('400M-W',2,'2106'),('400M-W',3,'2576'),('400M-W',4,'2578'),
('400M-W',5,'2063'),('400M-W',6,'2485'),('400M-W',7,'2585'),('400M-W',8,'2229');

-- every semi-final entry of the two events, with the vendor row
CREATE TEMP TABLE se ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, e.code ev, sem.st, sem.secs, sem.q, sem.bib
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='SEMI_FINAL'
JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
LEFT JOIN sem ON sem.ev=e.code AND sem.bib=p.bid_number::text AND sem.heat=h.heat_number
WHERE e.code IN ('400M-M','400M-W');

DO $$ BEGIN
  IF (SELECT count(*) FROM se) <> 48 OR (SELECT count(*) FROM se WHERE bib IS NULL) <> 0 OR (SELECT count(*) FROM sem) <> 48
     OR (SELECT count(*) FROM se WHERE q IS NOT NULL) <> 16 OR (SELECT count(*) FROM vf) <> 16
     OR EXISTS (SELECT 1 FROM vf LEFT JOIN sem ON sem.ev=vf.ev AND sem.bib=vf.bib AND sem.q IS NOT NULL WHERE sem.bib IS NULL)
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code IN ('400M-M','400M-W')
                AND (h.stage='FINAL' OR (h.stage='SEMI_FINAL' AND h.status<>'ON_TRACK')))
     OR EXISTS (SELECT 1 FROM track_results tr JOIN se ON se.ha_id=tr.heat_athlete_id)
  THEN RAISE EXCEPTION 'vendor rows do not match our semi-finals'; END IF;
END $$;

-- semi-finals: DNS, times / DNF, qualifiers, completed
UPDATE heat_athletes ha SET call_room_reported=false, call_room_reported_at=NULL FROM se WHERE se.ha_id=ha.id AND se.st='DNS';
INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes)
SELECT ha_id, :off::uuid, 'DNS', 'DNS on the photo finish semi-final result sheet.' FROM se WHERE st='DNS';
SELECT count(submit_track_result(ha_id, secs, NULL, NULL, st, '', :off::uuid)) AS semi_results FROM se WHERE st <> 'DNS';
UPDATE heat_athletes ha SET qualified_as = se.q FROM se WHERE se.ha_id = ha.id;
UPDATE heats SET status='COMPLETED' WHERE id IN (SELECT heat_id FROM se);

-- finals
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Manual photo finish mode: start list from the vendor''s qualifiers for final.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code IN ('400M-M','400M-W');
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, vf.lane, true, now()
FROM vf JOIN events e ON e.code=vf.ev JOIN heats h ON h.event_id=e.id AND h.stage='FINAL'
JOIN profiles p ON p.bid_number::text=vf.bib;
DO $$ BEGIN
  IF (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
      WHERE e.code IN ('400M-M','400M-W') AND h.stage='FINAL') <> 16
  THEN RAISE EXCEPTION 'final lanes'; END IF;
END $$;

-- Checks
SELECT e.code, h.stage, h.heat_number hn, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) FILTER (WHERE tr.status='FINISHED') times, count(tr.*) FILTER (WHERE tr.status IN ('DNF','DQ')) dnf,
  count(i.*) dns, coalesce(string_agg(ha.qualified_as,''),'') q
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id AND i.reported_status='DNS'
WHERE e.code IN ('400M-M','400M-W') AND h.stage IN ('SEMI_FINAL','FINAL')
GROUP BY 1,2,3,4 ORDER BY 1,2 DESC,3;
SELECT e.code, ha.lane_number lane, p.bid_number, p.sslc_name FROM heats h JOIN events e ON e.id=h.event_id
JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
WHERE e.code IN ('400M-M','400M-W') AND h.stage='FINAL' ORDER BY 1,2;
COMMIT;

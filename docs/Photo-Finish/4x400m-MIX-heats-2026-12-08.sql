-- 4x400m Mixed Relay, Day 2 (8 Dec 2026), from the photo finish vendor's sheets in docs/Day-2:
--  * Heats (6): who ran, times, DNS. Teams matched by college (vendor team numbers are not ours).
--    The vendor sheet wins over the roll call scans (ACET and HIT ran without a scan).
--    ACSCE ran in vendor heat 6 (5:03.52); our start list had it in heat 1 (its heat 1 line on the
--    sheet is a DNS duplicate) -> moved to heat 6, lane 8.
--    Vivekananda, Mysuru CE, UBDT, GSSS and AMC are on the vendor sheet (DNS) but not in our heats: ignored.
--  * Final: the 8 fastest times overall (q), lanes from the vendor's final start list, made like
--    /admin/photo-finish (on track, everyone reported, no scan).
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE rel(heat int, code text, st text, secs numeric, q text) ON COMMIT DROP;
INSERT INTO rel VALUES
(1,'NCE','FINISHED',302.95,NULL),
(1,'BHIT','FINISHED',315.41,NULL),
(1,'GECHASS','FINISHED',326.12,NULL),
(1,'ACET','FINISHED',365.29,NULL),
(1,'EPCET','DNS',NULL,NULL),
(1,'PESCE','DNS',NULL,NULL),
(2,'SCEM','FINISHED',267.54,'q'),
(2,'HIT','FINISHED',403.17,NULL),
(2,'VVIET','DNS',NULL,NULL),
(2,'TOCE','DNS',NULL,NULL),
(2,'AJIET','DNS',NULL,NULL),
(3,'MSRIT','FINISHED',284.62,'q'),
(3,'PDIT','FINISHED',310.19,NULL),
(3,'GECRAMA','FINISHED',320.71,NULL),
(3,'BAHCE','FINISHED',372.22,NULL),
(3,'BGSCET','DNS',NULL,NULL),
(3,'BIT','DNS',NULL,NULL),
(4,'AIET','FINISHED',264.87,'q'),
(4,'RNSIT','FINISHED',282.69,'q'),
(4,'RRCE','FINISHED',301.76,NULL),
(4,'DBIT','FINISHED',315.93,NULL),
(4,'NHCE','FINISHED',322.29,NULL),
(4,'MITT','FINISHED',322.65,NULL),
(4,'SSCE','DNS',NULL,NULL),
(5,'BMSCE','FINISHED',260.95,'q'),
(5,'SJEC','FINISHED',264.02,'q'),
(5,'MVJCE','FINISHED',296.84,NULL),
(5,'GCEM','FINISHED',308.94,NULL),
(5,'SJBIT','FINISHED',312.49,NULL),
(5,'HNNCE','DNS',NULL,NULL),
(5,'NIE','DNS',NULL,NULL),
(6,'KVGCE','FINISHED',264.43,'q'),
(6,'RVCE','FINISHED',287.52,'q'),
(6,'EWCE','FINISHED',302.17,NULL),
(6,'ACSCE','FINISHED',303.52,NULL),
(6,'GAT','FINISHED',305.82,NULL),
(6,'KSSEM','FINISHED',308.06,NULL);
-- final lanes (vendor final start list)
CREATE TEMP TABLE fl(lane int, code text) ON COMMIT DROP;
INSERT INTO fl VALUES (1,'RVCE'),(2,'MSRIT'),(3,'SCEM'),(4,'BMSCE'),(5,'SJEC'),(6,'KVGCE'),(7,'AIET'),(8,'RNSIT');

-- ACSCE: our heat 1 -> vendor heat 6 (lane 8 is free there)
UPDATE heat_athletes ha SET heat_id = (SELECT id FROM heats WHERE event_id=(SELECT id FROM events WHERE code='4X400M-MIX') AND stage='HEATS' AND heat_number=6), lane_number = 8
FROM relay_teams rt JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id
WHERE rt.id=ha.relay_team_id AND c.code='ACSCE' AND rt.event_id=(SELECT id FROM events WHERE code='4X400M-MIX')
  AND ha.heat_id=(SELECT id FROM heats WHERE event_id=(SELECT id FROM events WHERE code='4X400M-MIX') AND stage='HEATS' AND heat_number=1);

CREATE TEMP TABLE ent ON COMMIT DROP AS
SELECT ha.id ha_id, h.id heat_id, rt.id team_id, rel.code, rel.st, rel.secs, rel.q
FROM rel JOIN events e ON e.code='4X400M-MIX'
JOIN relay_teams rt ON rt.event_id=e.id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id AND c.code=rel.code
JOIN heats h ON h.event_id=e.id AND h.stage='HEATS' AND h.heat_number=rel.heat
JOIN heat_athletes ha ON ha.heat_id=h.id AND ha.relay_team_id=rt.id;

DO $$ BEGIN
  IF (SELECT count(*) FROM ent) <> 37 OR (SELECT count(*) FROM rel) <> 37
     OR (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
         WHERE e.code='4X400M-MIX' AND h.stage='HEATS') <> 37
     OR EXISTS (SELECT 1 FROM heats h JOIN events e ON e.id=h.event_id WHERE e.code='4X400M-MIX' AND (h.stage<>'HEATS' OR h.status<>'SCHEDULED'))
     OR (SELECT count(*) FROM rel WHERE q='q') <> 8
     OR (SELECT count(*) FROM fl JOIN rel ON rel.code=fl.code AND rel.q='q') <> 8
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
FROM ent, roll_calls rc
WHERE x.roll_call_id=rc.id AND rc.stage='HEATS' AND rc.event_id=(SELECT id FROM events WHERE code='4X400M-MIX') AND x.relay_team_id=ent.team_id;
UPDATE roll_calls rc SET status='DRAWN', drawn_at=now(), drawn_by=:off::uuid,
  num_heats=(SELECT count(*) FROM heats h WHERE h.event_id=rc.event_id AND h.stage='HEATS')
WHERE rc.stage='HEATS' AND rc.event_id=(SELECT id FROM events WHERE code='4X400M-MIX');

-- final: like /admin/photo-finish (on track, everyone reported)
INSERT INTO heats (event_id, schedule_item_id, stage, heat_number, status, call_room_opened_at, call_room_closed_at, call_room_close_note)
SELECT e.id, si.id, 'FINAL', 1, 'ON_TRACK', now(), now(), 'Manual photo finish mode: lanes from the vendor''s final start list.'
FROM events e JOIN schedule_items si ON si.event_id=e.id AND si.stage='FINAL' WHERE e.code='4X400M-MIX';
INSERT INTO heat_athletes (heat_id, relay_team_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, ent.team_id, fl.lane, true, now()
FROM fl JOIN ent ON ent.code=fl.code JOIN heats h ON h.event_id=(SELECT id FROM events WHERE code='4X400M-MIX') AND h.stage='FINAL';
DO $$ BEGIN
  IF (SELECT count(*) FROM heat_athletes ha JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id
      WHERE e.code='4X400M-MIX' AND h.stage='FINAL') <> 8
  THEN RAISE EXCEPTION 'final lanes'; END IF;
END $$;

-- Checks
SELECT h.stage, h.heat_number hn, h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran,
  count(tr.*) FILTER (WHERE tr.status='FINISHED') times, count(i.*) dns, coalesce(string_agg(ha.qualified_as,''),'') q
FROM heats h JOIN events e ON e.id=h.event_id JOIN heat_athletes ha ON ha.heat_id=h.id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id=ha.id AND i.reported_status='DNS'
WHERE e.code='4X400M-MIX' GROUP BY 1,2,3 ORDER BY 1 DESC,2;
SELECT ha.lane_number, c.code FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id
JOIN relay_teams rt ON rt.id=ha.relay_team_id JOIN squads s ON s.id=rt.squad_id JOIN colleges c ON c.id=s.college_id
WHERE h.event_id=(SELECT id FROM events WHERE code='4X400M-MIX') AND h.stage='FINAL' ORDER BY 1;
COMMIT;

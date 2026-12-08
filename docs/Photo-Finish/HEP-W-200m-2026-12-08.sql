-- Heptathlon Women 200m, Day 2 (8 Dec 2026), from the vendor's sheet (WhatsApp screenshot).
-- The group is sent from the roll call (8 reported -> one group; 3 unscanned = DNS), then the 200m marks.
-- 2026 (AIT) and 2080 (BAHCE) reported but are not on the 200m sheet -> 200m DNS.
-- Earlier heptathlon disciplines (100mH, HJ, SP) not entered here (no vendor sheet yet). No announcement.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 8 Dec 2026, do not run again
CREATE TEMP TABLE vd(bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO vd VALUES
('2538','FINISHED',31.21),('2619','FINISHED',31.22),('2011','FINISHED',33.03),
('2067','FINISHED',36.06),('2529','FINISHED',36.18),('2017','FINISHED',37.42),
('2026','DNS',NULL),('2080','DNS',NULL);
DO $$ BEGIN
  IF (SELECT array_agg(p.bid_number::text ORDER BY p.bid_number::text) FROM roll_call_entries x JOIN roll_calls rc ON rc.id=x.roll_call_id JOIN profiles p ON p.id=x.profile_id
      WHERE rc.event_id=(SELECT id FROM events WHERE code='HEP-W') AND x.status='REPORTED')
     IS DISTINCT FROM (SELECT array_agg(bib ORDER BY bib) FROM vd)
     OR EXISTS (SELECT 1 FROM heats WHERE event_id=(SELECT id FROM events WHERE code='HEP-W'))
  THEN RAISE EXCEPTION 'heptathlon roll call differs from the vendor'; END IF;
END $$;
SELECT prepare_heats_from_roll_call((SELECT id FROM events WHERE code='HEP-W'), 'FINAL', 8, :off::uuid);
SELECT count(submit_combined_result(ha.id, '200M', vd.secs, vd.st, :off::uuid)) AS hep_results
FROM vd JOIN profiles p ON p.bid_number::text=vd.bib
JOIN heat_athletes ha ON ha.profile_id=p.id JOIN heats h ON h.id=ha.heat_id AND h.event_id=(SELECT id FROM events WHERE code='HEP-W');

-- Checks
SELECT p.bid_number, c.code, cr.mark, cr.points, cr.status FROM combined_results cr JOIN heat_athletes ha ON ha.id=cr.heat_athlete_id
JOIN profiles p ON p.id=ha.profile_id JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id
JOIN heats h ON h.id=ha.heat_id WHERE h.event_id=(SELECT id FROM events WHERE code='HEP-W') ORDER BY cr.points DESC NULLS LAST;
SELECT h.status, count(*) n, count(*) FILTER (WHERE ha.call_room_reported) ran FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id
WHERE h.event_id=(SELECT id FROM events WHERE code='HEP-W') GROUP BY 1;
COMMIT;

-- 800m Men final, 7 Dec 2026, from the vendor's final result sheet (docs/Day-1/MENS 800m Run FINAL.pdf).
-- Final heat already exists (12 qualifiers, ON_TRACK). 1381 DNS. Then points.
\set ev '''cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85'''
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
CREATE TEMP TABLE fin(bib text, st text, secs numeric) ON COMMIT DROP;
INSERT INTO fin VALUES
 ('1151','FINISHED',125.50),('536','FINISHED',126.80),('409','FINISHED',126.91),('987','FINISHED',127.00),
 ('774','FINISHED',134.78),('741','FINISHED',136.25),('1283','FINISHED',138.25),('174','FINISHED',139.13),
 ('407','FINISHED',144.18),('1083','FINISHED',149.59),('694','FINISHED',163.12),('1381','DNS',NULL);
DO $$ BEGIN
  IF (SELECT count(*) FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN heat_athletes ha ON ha.profile_id=p.id
      JOIN heats h ON h.id=ha.heat_id AND h.event_id='cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage='FINAL' AND h.status='ON_TRACK') <> 12
  THEN RAISE EXCEPTION 'final entries do not match'; END IF;
END $$;
SELECT count(submit_track_result(ha.id, fin.secs, NULL, NULL, fin.st, '', :off::uuid)) AS results
FROM fin JOIN profiles p ON p.bid_number::text=fin.bib JOIN heat_athletes ha ON ha.profile_id=p.id
JOIN heats h ON h.id=ha.heat_id AND h.event_id=:ev::uuid AND h.stage='FINAL';
UPDATE heats SET status='COMPLETED' WHERE event_id=:ev::uuid AND stage='FINAL';
SELECT allocate_event_points(:ev::uuid, (SELECT id FROM heats WHERE event_id=:ev::uuid AND stage='FINAL'))->>'placers_awarded' placers;
SELECT ha.lane_number, p.bid_number, p.sslc_name, tr.status, tr.time_seconds, tp.place, tp.points
FROM heats h JOIN heat_athletes ha ON ha.heat_id=h.id JOIN profiles p ON p.id=ha.profile_id
LEFT JOIN track_results tr ON tr.heat_athlete_id=ha.id LEFT JOIN team_points tp ON tp.event_id=h.event_id AND tp.profile_id=p.id
WHERE h.event_id=:ev::uuid AND h.stage='FINAL' ORDER BY tr.time_seconds NULLS LAST;
COMMIT;

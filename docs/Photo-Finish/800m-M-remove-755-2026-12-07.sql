-- Undo 800m-M-add-755: user decided (7 Dec) Rehan Khan (755) stays out of 800m Men. Lanes back as before.
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
DELETE FROM heat_athletes ha USING heats h, profiles p
WHERE h.id = ha.heat_id AND p.id = ha.profile_id AND h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85'
  AND h.stage = 'HEATS' AND p.bid_number = 755;
UPDATE heat_athletes ha SET lane_number = ha.lane_number + 100
FROM heats h WHERE h.id = ha.heat_id AND h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND ha.lane_number >= 19;
UPDATE heat_athletes ha SET lane_number = ha.lane_number - 101
FROM heats h WHERE h.id = ha.heat_id AND h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND ha.lane_number >= 119;
SELECT count(*) entries, count(tr.*) times, max(ha.lane_number) maxlane,
  (SELECT count(*) FROM heat_athletes x JOIN profiles p ON p.id=x.profile_id WHERE p.bid_number=755 AND x.heat_id IN (SELECT id FROM heats WHERE event_id='cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85')) still_755
FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id LEFT JOIN track_results tr ON tr.heat_athlete_id = ha.id
WHERE h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2;
COMMIT;

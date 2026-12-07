-- 800m Men heat 2: add bib 755 Rehan Khan (KNSIT), 18th in 3:07.21 on the vendor sheet.
-- Not registered for 800m (only 100M-M); user said add him (7 Dec). No registration/fee added.
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
-- move heat 2's DNS rows one lane down to free lane 18
UPDATE heat_athletes ha SET lane_number = ha.lane_number + 100
FROM heats h WHERE h.id = ha.heat_id AND h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND ha.lane_number >= 18;
UPDATE heat_athletes ha SET lane_number = ha.lane_number - 99
FROM heats h WHERE h.id = ha.heat_id AND h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND ha.lane_number >= 118;
INSERT INTO heat_athletes (heat_id, profile_id, lane_number, call_room_reported, call_room_reported_at)
SELECT h.id, p.id, 18, true, now() FROM heats h, profiles p
WHERE h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND p.bid_number = 755;
SELECT submit_track_result(ha.id, 187.21, NULL, NULL, 'FINISHED', '', '1142860d-facf-42ce-9c99-12a526a0f7c8')
FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id JOIN profiles p ON p.id = ha.profile_id
WHERE h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND p.bid_number = 755;
SELECT ha.lane_number, p.bid_number, p.sslc_name, tr.time_seconds, i.reported_status
FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id JOIN profiles p ON p.id = ha.profile_id
LEFT JOIN track_results tr ON tr.heat_athlete_id = ha.id LEFT JOIN call_room_inspections i ON i.heat_athlete_id = ha.id
WHERE h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2 AND ha.lane_number BETWEEN 16 AND 20 ORDER BY 1;
SELECT count(*) entries, count(tr.*) times FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id LEFT JOIN track_results tr ON tr.heat_athlete_id = ha.id
WHERE h.event_id = 'cd4f264b-e0f1-4dcc-a2d6-f327a2eddc85' AND h.stage = 'HEATS' AND h.heat_number = 2;
COMMIT;

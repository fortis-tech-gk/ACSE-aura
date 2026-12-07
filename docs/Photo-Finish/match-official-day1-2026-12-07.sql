-- Day 1 (7 Dec 2026): match production to the official result sheet (docs/Day-1/Dr. ACS AURA DAY 1 RESULT.pdf),
-- on the user's instruction.
--  * Javelin Women 2235 Sneha K P: round 2 20.98 (app) -> 20.89 (official sheet).
--  * High Jump Men 375 Sachin K: the attempt card shows 1.60 O and 1.63 XO, but the official sheet has him
--    outside the top 8 (7th 922 at 1.63, 8th 941 at 1.60). His 1.60 is set to XXX and 1.63 removed, so his
--    best is 1.55 and the places follow the official sheet.
\set off '''1142860d-facf-42ce-9c99-12a526a0f7c8'''
BEGIN;  -- APPLIED ON PROD 7 Dec 2026, do not run again
UPDATE field_attempts fa SET mark_meters = 20.89
FROM heat_athletes ha, profiles p, heats h, events e
WHERE ha.id=fa.heat_athlete_id AND p.id=ha.profile_id AND h.id=ha.heat_id AND e.id=h.event_id
  AND e.code='JT-W' AND p.bid_number=2235 AND fa.round_number=2 AND fa.mark_meters=20.98;

DELETE FROM vertical_jump_attempts v USING heat_athletes ha, profiles p, heats h, events e
WHERE ha.id=v.heat_athlete_id AND p.id=ha.profile_id AND h.id=ha.heat_id AND e.id=h.event_id
  AND e.code='HJ-M' AND p.bid_number=375 AND v.bar_height_meters >= 1.60;
INSERT INTO vertical_jump_attempts (heat_athlete_id, bar_height_meters, attempt_number, result, recorded_by)
SELECT ha.id, 1.60, n, 'X', :off::uuid FROM heat_athletes ha JOIN profiles p ON p.id=ha.profile_id
JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id, generate_series(1,3) n
WHERE e.code='HJ-M' AND p.bid_number=375;

SELECT e.code, allocate_event_points(e.id, h.id)->>'placers_awarded' placers
FROM events e JOIN heats h ON h.event_id=e.id AND h.stage='FINAL' WHERE e.code IN ('JT-W','HJ-M');
SELECT p.bid_number, string_agg(v.bar_height_meters||':'||v.result, ' ' ORDER BY v.bar_height_meters, v.attempt_number)
FROM vertical_jump_attempts v JOIN heat_athletes ha ON ha.id=v.heat_athlete_id JOIN profiles p ON p.id=ha.profile_id
JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id WHERE e.code='HJ-M' AND p.bid_number=375 GROUP BY 1;
SELECT max(mark_meters) best_2235 FROM field_attempts fa JOIN heat_athletes ha ON ha.id=fa.heat_athlete_id
JOIN profiles p ON p.id=ha.profile_id JOIN heats h ON h.id=ha.heat_id JOIN events e ON e.id=h.event_id WHERE e.code='JT-W' AND p.bid_number=2235;
COMMIT;

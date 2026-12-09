-- 9 Dec 2026: 110m Hurdles Men went straight from heats to the final (vendor), so the unused semi-final
-- slot (09:45, call room 09:15) is removed from the schedule (user). Nothing referenced it.
BEGIN;  -- APPLIED ON PROD 9 Dec 2026, do not run again
DELETE FROM schedule_items
WHERE id='e0caed07-33d9-4816-9c58-084c0cf3d76e' AND stage='SEMI_FINAL'
  AND event_id=(SELECT id FROM events WHERE code='110H-M')
  AND NOT EXISTS (SELECT 1 FROM heats WHERE schedule_item_id='e0caed07-33d9-4816-9c58-084c0cf3d76e');
SELECT e.code, si.stage, si.scheduled_time, si.call_room_time FROM schedule_items si JOIN events e ON e.id=si.event_id
WHERE e.code='110H-M' ORDER BY 3;
COMMIT;

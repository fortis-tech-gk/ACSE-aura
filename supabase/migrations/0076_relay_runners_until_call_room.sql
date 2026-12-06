-- 0076: Relay runners stay open until 1 hour before the relay's call room time (6-12-2026).
--
-- Until now both PED changes in the athletes app closed at 22:00 IST the day before the event
-- (0053). From now on:
--   * Reserve swaps (individual events): unchanged, 22:00 IST the day before.
--   * Relay runners / legs (category 'relay'): open until 1 hour before the call room time of the
--     relay's first scheduled round. Call room time = schedule_items.call_room_time on the
--     session date; when it is not set, 45 min before the scheduled start (same fallback as the
--     API's call room reminders).
-- Both still close as soon as the call room has started work on the event (ped_event_started).
--
-- ped_change_deadline() keeps its signature, so ped_swap_reserve / ped_set_relay_runners and
-- ped_assert_before_deadline pick the new rule up without being redefined.

BEGIN;

CREATE OR REPLACE FUNCTION public.ped_change_deadline(p_event_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE
    WHEN (SELECT category FROM events WHERE id = p_event_id) = 'relay' THEN
      min(
        ((ss.session_date
          + COALESCE(si.call_room_time, si.scheduled_time - interval '45 minutes'))
          AT TIME ZONE 'Asia/Kolkata')
      ) - interval '1 hour'
    ELSE
      ((min(ss.session_date) - 1)::timestamp + time '22:00') AT TIME ZONE 'Asia/Kolkata'
  END
  FROM schedule_items si JOIN schedule_sessions ss ON ss.id = si.session_id
  WHERE si.event_id = p_event_id
$$;

CREATE OR REPLACE FUNCTION public.ped_assert_before_deadline(p_event_id UUID, p_event_name TEXT)
RETURNS VOID
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_deadline TIMESTAMPTZ := ped_change_deadline(p_event_id);
BEGIN
  IF v_deadline IS NOT NULL AND now() > v_deadline THEN
    RAISE EXCEPTION 'Changes for % closed at % on %.', p_event_name,
      CASE WHEN to_char(v_deadline AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') = '22:00' THEN '10 PM'
           ELSE ltrim(to_char(v_deadline AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'), '0') END,
      to_char(v_deadline AT TIME ZONE 'Asia/Kolkata', 'DD Mon');
  END IF;
  IF ped_event_started(p_event_id) THEN
    RAISE EXCEPTION '% has already started at the call room; changes are closed.', p_event_name;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ped_change_deadline(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ped_assert_before_deadline(UUID, TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.ped_change_deadline(UUID) TO service_role;
    GRANT EXECUTE ON FUNCTION public.ped_assert_before_deadline(UUID, TEXT) TO service_role;
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';

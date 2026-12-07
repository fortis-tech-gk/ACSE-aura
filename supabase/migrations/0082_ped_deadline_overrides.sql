-- 0082: reopen PED changes for an event for a while (7 Dec 2026).
-- The meet office can extend the PED change deadline of one event (e.g. relay runners after the
-- 1-hour-before-call-room cutoff) by putting a row here. ped_change_deadline() returns the later of
-- the normal deadline and an override that is still in the future. Changes still close the moment
-- the event's roll call / call room starts (ped_event_started).
BEGIN;

CREATE TABLE IF NOT EXISTS ped_deadline_overrides (
  event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  open_until TIMESTAMPTZ NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE ped_deadline_overrides ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.ped_change_deadline(p_event_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH base AS (
    SELECT CASE
      WHEN (SELECT category FROM events WHERE id = p_event_id) = 'relay' THEN
        min(
          ((ss.session_date
            + COALESCE(si.call_room_time, si.scheduled_time - interval '45 minutes'))
            AT TIME ZONE 'Asia/Kolkata')
        ) - interval '1 hour'
      ELSE
        ((min(ss.session_date) - 1)::timestamp + time '22:00') AT TIME ZONE 'Asia/Kolkata'
    END AS d
    FROM schedule_items si JOIN schedule_sessions ss ON ss.id = si.session_id
    WHERE si.event_id = p_event_id
  )
  SELECT CASE
    WHEN o.open_until IS NOT NULL AND o.open_until > now() AND (base.d IS NULL OR o.open_until > base.d) THEN o.open_until
    ELSE base.d
  END
  FROM base LEFT JOIN ped_deadline_overrides o ON o.event_id = p_event_id
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';

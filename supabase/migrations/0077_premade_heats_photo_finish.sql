-- 0077: First-round heats come from the photo finish vendor's start list (6-12-2026).
--
-- The call room no longer prepares heats. The meet office loads the vendor's heats / flights
-- (heat, lane or order, bib) ahead of the day with scripts/meet/load_start_list.py; those heats are
-- marked premade = TRUE and stay SCHEDULED. On the day:
--   * the call room scans everyone in on the event roll call, as before (opened automatically at
--     the call room time if nobody opened it);
--   * at the event's start time the API calls close_premade_heats(): every athlete / team present
--     on the roll call is marked reported in their heat (a reserve who came in takes the absent
--     athlete's lane), scratches are recorded, and each heat is closed with advance_heat_to_track(),
--     which makes everyone else DNS. The heats then go to the referee.
-- Heats the app builds later (semi-finals / finals) are not premade and keep the per-heat call room.

BEGIN;

ALTER TABLE heats ADD COLUMN IF NOT EXISTS premade BOOLEAN NOT NULL DEFAULT FALSE;
COMMENT ON COLUMN heats.premade IS
  'TRUE: loaded from the photo finish start list. Closed at the start time from the event roll call (close_premade_heats).';

-- Copies the event roll call into the start-list heats of the round (no closing): a reserve who came
-- in takes the absent athlete's place, present = reported, scratched = SCRATCH. Also run before a
-- single heat is closed early (referee override / per-heat call room).
CREATE OR REPLACE FUNCTION public.sync_premade_heats(p_event_id UUID, p_stage TEXT, p_official_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_rc UUID;
BEGIN
  SELECT id INTO v_rc FROM roll_calls WHERE event_id = p_event_id AND stage = p_stage;
  IF v_rc IS NULL THEN
    RETURN;
  END IF;
  -- A reserve who came in at the roll call takes the absent athlete's place in the heat
  UPDATE heat_athletes ha
  SET profile_id = e.profile_id
  FROM roll_call_entries e, heats h
  WHERE e.roll_call_id = v_rc
    AND e.substituted_for IS NOT NULL
    AND ha.profile_id = e.substituted_for
    AND h.id = ha.heat_id AND h.event_id = p_event_id AND h.stage = p_stage AND h.premade
    AND h.status IN ('SCHEDULED', 'CALL_ROOM')
    AND NOT EXISTS (
      SELECT 1 FROM heat_athletes x JOIN heats hx ON hx.id = x.heat_id
      WHERE hx.event_id = p_event_id AND hx.stage = p_stage AND x.profile_id = e.profile_id
    );

  -- Present on the roll call = reported in their heat
  UPDATE heat_athletes ha
  SET call_room_reported = TRUE,
      call_room_reported_at = COALESCE(e.reported_at, timezone('utc'::text, now()))
  FROM roll_call_entries e, heats h
  WHERE e.roll_call_id = v_rc
    AND e.status = 'REPORTED'
    AND h.id = ha.heat_id AND h.event_id = p_event_id AND h.stage = p_stage AND h.premade
    AND h.status IN ('SCHEDULED', 'CALL_ROOM')
    AND NOT ha.call_room_reported
    AND ((e.profile_id IS NOT NULL AND ha.profile_id = e.profile_id)
      OR (e.relay_team_id IS NOT NULL AND ha.relay_team_id = e.relay_team_id));

  -- Scratched at the roll call: shown as SCRATCH, not DNS
  INSERT INTO call_room_inspections (heat_athlete_id, inspected_by, reported_status, notes, inspected_at)
  SELECT ha.id, p_official_id, 'SCRATCH', 'Scratched at the roll call.', timezone('utc'::text, now())
  FROM roll_call_entries e
  JOIN heats h ON h.event_id = p_event_id AND h.stage = p_stage AND h.premade AND h.status IN ('SCHEDULED', 'CALL_ROOM')
  JOIN heat_athletes ha ON ha.heat_id = h.id
    AND ((e.profile_id IS NOT NULL AND ha.profile_id = e.profile_id)
      OR (e.relay_team_id IS NOT NULL AND ha.relay_team_id = e.relay_team_id))
  WHERE e.roll_call_id = v_rc AND e.status = 'SCRATCH' AND NOT ha.call_room_reported
  ON CONFLICT (heat_athlete_id) DO UPDATE SET
    reported_status = 'SCRATCH', notes = EXCLUDED.notes, inspected_at = EXCLUDED.inspected_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_premade_heats(
  p_event_id UUID,
  p_stage TEXT,
  p_official_id UUID DEFAULT NULL,
  p_force BOOLEAN DEFAULT FALSE
) RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_rc UUID;
  v_present INTEGER := 0;
  v_heats INTEGER := 0;
  v_dns INTEGER := 0;
  v_unplaced INTEGER := 0;
  v_res JSONB;
  r RECORD;
BEGIN
  -- Same lock as open_roll_call / the roll call draw
  PERFORM pg_advisory_xact_lock(hashtext('roll_call_' || p_event_id::text || '_' || p_stage));

  IF NOT EXISTS (
    SELECT 1 FROM heats WHERE event_id = p_event_id AND stage = p_stage AND premade AND status IN ('SCHEDULED', 'CALL_ROOM')
  ) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'No start-list heats waiting for this round.');
  END IF;

  SELECT id INTO v_rc FROM roll_calls WHERE event_id = p_event_id AND stage = p_stage;
  IF v_rc IS NOT NULL THEN
    SELECT count(*) INTO v_present FROM roll_call_entries WHERE roll_call_id = v_rc AND status = 'REPORTED';
  END IF;
  -- Nobody scanned at all: the call room did not use the app. Do not wipe the whole event out.
  IF v_present = 0 AND NOT p_force THEN
    RETURN jsonb_build_object('success', false, 'skipped', 'Nobody is marked present on the roll call.');
  END IF;

  PERFORM sync_premade_heats(p_event_id, p_stage, p_official_id);

  IF v_rc IS NOT NULL THEN
    -- Present on the roll call but in no heat of this round (not on the start list)
    SELECT count(*) INTO v_unplaced
    FROM roll_call_entries e
    WHERE e.roll_call_id = v_rc AND e.status = 'REPORTED'
      AND NOT EXISTS (
        SELECT 1 FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id
        WHERE h.event_id = p_event_id AND h.stage = p_stage
          AND ((e.profile_id IS NOT NULL AND ha.profile_id = e.profile_id)
            OR (e.relay_team_id IS NOT NULL AND ha.relay_team_id = e.relay_team_id))
      );
  END IF;

  -- Close every heat: whoever has not reported is DNS
  FOR r IN
    SELECT id FROM heats
    WHERE event_id = p_event_id AND stage = p_stage AND premade AND status IN ('SCHEDULED', 'CALL_ROOM')
    ORDER BY heat_number
  LOOP
    v_res := advance_heat_to_track(r.id, p_official_id);
    v_heats := v_heats + 1;
    v_dns := v_dns + COALESCE((v_res->>'dns_athletes')::int, 0);
    UPDATE heats
    SET call_room_opened_at = COALESCE(call_room_opened_at, timezone('utc'::text, now())),
        call_room_close_note = 'Start-list heat (photo finish). Closed at the start time from the event roll call: athletes not scanned in are DNS.'
    WHERE id = r.id;
  END LOOP;

  IF v_rc IS NOT NULL THEN
    UPDATE roll_calls
    SET status = 'DRAWN', drawn_at = timezone('utc'::text, now()), drawn_by = p_official_id,
        num_heats = (SELECT count(*) FROM heats WHERE event_id = p_event_id AND stage = p_stage)
    WHERE id = v_rc;
  ELSE
    INSERT INTO roll_calls (event_id, stage, status, drawn_at, drawn_by, num_heats)
    VALUES (p_event_id, p_stage, 'DRAWN', timezone('utc'::text, now()), p_official_id,
            (SELECT count(*) FROM heats WHERE event_id = p_event_id AND stage = p_stage))
    ON CONFLICT (event_id, stage) DO UPDATE SET status = 'DRAWN', drawn_at = EXCLUDED.drawn_at;
  END IF;

  RETURN jsonb_build_object('success', true, 'heats_closed', v_heats, 'present', v_present, 'dns', v_dns, 'present_not_in_a_heat', v_unplaced);
END;
$$;

COMMIT;

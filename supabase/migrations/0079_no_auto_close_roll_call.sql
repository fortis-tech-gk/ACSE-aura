-- 0079 (7 Dec 2026): start-list roll calls are NOT closed automatically at the start time any more.
-- User decision on Day 1: the call room official ends the roll call by hand ("Close roll call" button).
-- The API minute tick still calls close_premade_heats with no official; that call is now refused.
-- A close by an official (p_official_id set) works as before: scanned = in their lane, rest DNS.
CREATE OR REPLACE FUNCTION public.close_premade_heats(p_event_id uuid, p_stage text, p_official_id uuid DEFAULT NULL::uuid, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rc UUID;
  v_present INTEGER := 0;
  v_heats INTEGER := 0;
  v_dns INTEGER := 0;
  v_unplaced INTEGER := 0;
  v_res JSONB;
  r RECORD;
BEGIN
  IF p_official_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'Automatic close is off: the call room closes the roll call by hand.');
  END IF;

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
$function$

;

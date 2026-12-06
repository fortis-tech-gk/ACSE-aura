-- 0074 (6 Dec 2026, user request): a reserve can be ADDED as the college's 2nd entry.
--
-- Until now the PED could bring a reserve into an event only by swapping out one of the
-- college's entrants, even when the college had just 1 athlete in it. VTU allows 2 per college
-- per event, so:
--   * College has fewer than 2 (non-withdrawn) athletes in the event: the reserve is ADDED,
--     nobody goes out (p_out_profile_id NULL). Replacing someone is still allowed.
--   * College already has 2: the reserve can only come in by replacing one of them (as before).
--   * The reserve ALWAYS gives up one of their own individual events (whether they have 1 or 2),
--     so moving into the reserve event never raises their event count. Before this, only a
--     reserve with 2 events had to give one up.
--   * Fees are unchanged (nothing is charged for the change).
-- A withdrawn athlete's leftover entry in the event does not hold a slot: it is removed when
-- the reserve is added.
-- Signature unchanged (grants stay). Safe to re-run. Apply by hand with psql (staging first),
-- then add the history row on production.

BEGIN;

CREATE OR REPLACE FUNCTION public.ped_swap_reserve(
  p_college_id UUID,
  p_event_id UUID,
  p_out_profile_id UUID,          -- NULL: add the reserve as an extra entry (college has < 2)
  p_reserve_profile_id UUID,
  p_give_up_event_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  r_event RECORD;
  r_out RECORD;
  r_res RECORD;
  r_give RECORD;
  v_regulars INT;
  v_entries INT;
  v_ha RECORD;
  v_lane INT;
  v_mode TEXT := CASE WHEN p_out_profile_id IS NULL THEN 'ADD' ELSE 'REPLACE' END;
  v_gave_up TEXT := NULL;
  v_dropped_reserve TEXT := NULL;
  v_dropped_event UUID := NULL;
  v_out_name TEXT := NULL;
BEGIN
  SELECT id, name, code, category INTO r_event FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event not found.'; END IF;
  IF r_event.category = 'relay' OR upper(r_event.code) IN ('HM-M', 'HM-W') THEN
    RAISE EXCEPTION 'Reserve swaps are for individual events only. For relays choose the 4 runners instead.';
  END IF;

  SELECT p.id, p.sslc_name, p.squad_id, p.accreditation_status, s.college_id INTO r_res
  FROM profiles p JOIN squads s ON s.id = p.squad_id WHERE p.id = p_reserve_profile_id;
  IF r_res.id IS NULL OR r_res.college_id <> p_college_id THEN
    RAISE EXCEPTION 'The reserve must be from your college.';
  END IF;
  IF r_res.accreditation_status = 'WITHDrAWN' THEN
    RAISE EXCEPTION '% has been withdrawn and cannot come in.', r_res.sslc_name;
  END IF;

  IF p_out_profile_id IS NOT NULL THEN
    SELECT p.id, p.sslc_name, p.squad_id, p.accreditation_status, s.college_id INTO r_out
    FROM profiles p JOIN squads s ON s.id = p.squad_id WHERE p.id = p_out_profile_id;
    IF r_out.id IS NULL OR r_out.college_id <> p_college_id THEN
      RAISE EXCEPTION 'Both athletes must be from your college.';
    END IF;
    IF r_out.squad_id <> r_res.squad_id THEN
      RAISE EXCEPTION 'The reserve must be in the same squad (Men / Women) as the athlete going out.';
    END IF;
    v_out_name := r_out.sslc_name;
  END IF;

  -- One change at a time per squad
  PERFORM pg_advisory_xact_lock(hashtextextended('pedswap:' || r_res.squad_id::text, 0));

  PERFORM ped_assert_before_deadline(p_event_id, r_event.name);

  IF p_out_profile_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM registrations WHERE profile_id = p_out_profile_id AND event_id = p_event_id AND kind = 'regular') THEN
    RAISE EXCEPTION '% is not entered in %.', r_out.sslc_name, r_event.name;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM registrations WHERE profile_id = p_reserve_profile_id AND event_id = p_event_id AND kind = 'reserve') THEN
    RAISE EXCEPTION '% is not the reserve for %.', r_res.sslc_name, r_event.name;
  END IF;

  -- A later round already drawn means athletes have qualified; nobody can be swapped in then
  IF EXISTS (SELECT 1 FROM heats WHERE event_id = p_event_id AND stage IN ('SEMI_FINAL', 'FINAL'))
     AND EXISTS (SELECT 1 FROM heats WHERE event_id = p_event_id AND stage IN ('HEATS', 'QUALIFYING')) THEN
    RAISE EXCEPTION '% has moved past its first round.', r_event.name;
  END IF;

  -- Adding (nobody out): only while the college has fewer than 2 athletes in the event
  IF p_out_profile_id IS NULL THEN
    SELECT count(*) INTO v_entries
    FROM registrations r JOIN profiles p ON p.id = r.profile_id
    WHERE p.squad_id = r_res.squad_id AND r.event_id = p_event_id AND r.kind = 'regular'
      AND p.accreditation_status IS DISTINCT FROM 'WITHDrAWN';
    IF v_entries >= 2 THEN
      RAISE EXCEPTION 'Your college already has 2 athletes in %. Choose the athlete going out.', r_event.name
        USING ERRCODE = 'P0001', HINT = 'OUT_REQUIRED';
    END IF;
    -- Heats already drawn: there is no empty lane to put the reserve in
    IF EXISTS (SELECT 1 FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id WHERE h.event_id = p_event_id) THEN
      RAISE EXCEPTION 'Heats for % are already drawn. The reserve can only replace an athlete now.', r_event.name;
    END IF;
    -- A withdrawn athlete's leftover entry does not hold one of the 2 places
    DELETE FROM registrations r USING profiles p
    WHERE p.id = r.profile_id AND p.squad_id = r_res.squad_id AND r.event_id = p_event_id
      AND r.kind = 'regular' AND p.accreditation_status = 'WITHDrAWN';
  END IF;

  -- The reserve always gives up one of their own individual events (event count never goes up)
  SELECT count(*) INTO v_regulars FROM registrations WHERE profile_id = p_reserve_profile_id AND kind = 'regular';
  IF v_regulars >= 1 THEN
    IF p_give_up_event_id IS NULL THEN
      RAISE EXCEPTION '% must give up one of their own events to enter %. Choose the event to give up.', r_res.sslc_name, r_event.name
        USING ERRCODE = 'P0001', HINT = 'GIVE_UP_REQUIRED';
    END IF;
    SELECT e.id, e.name INTO r_give
    FROM registrations r JOIN events e ON e.id = r.event_id
    WHERE r.profile_id = p_reserve_profile_id AND r.event_id = p_give_up_event_id AND r.kind = 'regular';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The event to give up must be one of %''s own events.', r_res.sslc_name;
    END IF;
    PERFORM ped_assert_before_deadline(r_give.id, r_give.name);
    -- Out of the given-up event's drawn heat (the lane stays empty)
    FOR v_ha IN
      SELECT ha.id FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id
      WHERE h.event_id = r_give.id AND ha.profile_id = p_reserve_profile_id
    LOOP
      IF ped_entry_has_result(v_ha.id) THEN
        RAISE EXCEPTION '% already has a result in %.', r_res.sslc_name, r_give.name;
      END IF;
      DELETE FROM call_room_inspections WHERE heat_athlete_id = v_ha.id;
      DELETE FROM heat_athletes WHERE id = v_ha.id;
    END LOOP;
    DELETE FROM registrations WHERE profile_id = p_reserve_profile_id AND event_id = r_give.id AND kind = 'regular';
    v_gave_up := r_give.name;
  ELSIF p_give_up_event_id IS NOT NULL THEN
    RAISE EXCEPTION '% has no other individual event to give up.', r_res.sslc_name;
  END IF;

  IF p_out_profile_id IS NOT NULL THEN
    -- Drawn heat: the reserve takes the outgoing athlete's lane / order
    FOR v_ha IN
      SELECT ha.id, ha.lane_number FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id
      WHERE h.event_id = p_event_id AND ha.profile_id = p_out_profile_id
    LOOP
      IF ped_entry_has_result(v_ha.id) THEN
        RAISE EXCEPTION '% already has a result in %.', r_out.sslc_name, r_event.name;
      END IF;
      DELETE FROM call_room_inspections WHERE heat_athlete_id = v_ha.id;
      UPDATE heat_athletes
      SET profile_id = p_reserve_profile_id, seed_mark = '', call_room_reported = FALSE, call_room_reported_at = NULL
      WHERE id = v_ha.id;
      v_lane := v_ha.lane_number;
    END LOOP;
    -- Out first (frees the college slot)
    DELETE FROM registrations WHERE profile_id = p_out_profile_id AND event_id = p_event_id AND kind = 'regular';
  END IF;

  -- The reserve becomes a regular entry
  UPDATE registrations SET kind = 'regular' WHERE profile_id = p_reserve_profile_id AND event_id = p_event_id AND kind = 'reserve';

  -- Rule 36 for the outgoing athlete (an event the call room has already started is left alone)
  IF p_out_profile_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM registrations WHERE profile_id = p_out_profile_id AND kind = 'regular') THEN
    SELECT e.name, e.id INTO v_dropped_reserve, v_dropped_event
    FROM registrations r JOIN events e ON e.id = r.event_id
    WHERE r.profile_id = p_out_profile_id AND r.kind = 'reserve';
    IF v_dropped_reserve IS NOT NULL AND NOT ped_event_started(v_dropped_event) THEN
      DELETE FROM registrations WHERE profile_id = p_out_profile_id AND kind = 'reserve';
    ELSE
      v_dropped_reserve := NULL;
    END IF;
  END IF;

  INSERT INTO ped_change_log (college_id, event_id, kind, details)
  VALUES (p_college_id, p_event_id, 'RESERVE_SWAP', jsonb_build_object(
    'mode', v_mode,
    'out_profile_id', p_out_profile_id, 'out_name', v_out_name,
    'in_profile_id', p_reserve_profile_id, 'in_name', r_res.sslc_name,
    'gave_up_event_id', p_give_up_event_id, 'gave_up_event', v_gave_up,
    'dropped_reserve_event', v_dropped_reserve, 'lane', v_lane));

  RETURN jsonb_build_object(
    'success', true,
    'mode', v_mode,
    'event', r_event.name,
    'out', v_out_name,
    'in', r_res.sslc_name,
    'lane', v_lane,
    'gaveUp', v_gave_up,
    'droppedReserve', v_dropped_reserve
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ped_swap_reserve(UUID, UUID, UUID, UUID, UUID) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.ped_swap_reserve(UUID, UUID, UUID, UUID, UUID) TO service_role;
  END IF;
END $$;

COMMIT;

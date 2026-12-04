-- 0073 (4 Dec 2026, user request): Decathlon / Heptathlon go through the call room's roll call too.
--
-- Until now open_roll_call refused combined events, so their one group could only be made by the
-- meet admin's heat draw (Admin > Schedule). Now the call room opens the roll call, scans the
-- athletes and presses Prepare heats like any other event: generate_heat_draw already makes a
-- combined event ONE group (not a heat event -> a straight FINAL, single group), and
-- prepare_heats_from_roll_call sends it to the referee with everyone who reported.
-- The admin draw still works as a fallback.
--
-- Only change: the "Combined events are not drawn from a roll call." check is gone. Everything else
-- is open_roll_call exactly as in 0049.
-- Safe to re-run. Apply by hand with psql (staging first), then add the history row on production.

BEGIN;

CREATE OR REPLACE FUNCTION open_roll_call(p_event_id UUID, p_stage TEXT, p_official_id UUID)
RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  r_event RECORD;
  v_rc UUID;
  v_status TEXT;
  v_added INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('roll_call_' || p_event_id::text || '_' || p_stage));

  SELECT id, name, category INTO r_event FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM heats WHERE event_id = p_event_id
      AND (CASE stage WHEN 'QUALIFYING' THEN 1 WHEN 'HEATS' THEN 1 WHEN 'SEMI_FINAL' THEN 2 ELSE 3 END)
        < (CASE p_stage WHEN 'QUALIFYING' THEN 1 WHEN 'HEATS' THEN 1 WHEN 'SEMI_FINAL' THEN 2 ELSE 3 END)
  ) THEN
    RAISE EXCEPTION 'A roll call is only for the first round of %.', r_event.name;
  END IF;
  IF EXISTS (SELECT 1 FROM heats WHERE event_id = p_event_id AND stage = p_stage AND status <> 'SCHEDULED') THEN
    RAISE EXCEPTION 'The heats of % are already under way.', r_event.name;
  END IF;

  INSERT INTO roll_calls (event_id, stage, opened_by)
  VALUES (p_event_id, p_stage, p_official_id)
  ON CONFLICT (event_id, stage) DO NOTHING;
  SELECT id, status INTO v_rc, v_status FROM roll_calls WHERE event_id = p_event_id AND stage = p_stage;
  IF v_status = 'DRAWN' THEN
    RAISE EXCEPTION 'The heats of % were already prepared from the roll call.', r_event.name;
  END IF;

  -- Everyone who may compete (added again if they became eligible after the roll call opened)
  IF r_event.category = 'relay' THEN
    INSERT INTO roll_call_entries (roll_call_id, relay_team_id)
    SELECT v_rc, rt.id
    FROM relay_teams rt JOIN squads s ON s.id = rt.squad_id
    WHERE rt.event_id = p_event_id AND s.payment_status = 'VERIFIED'
      AND (SELECT count(*) FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id
           WHERE rm.relay_team_id = rt.id AND p.accreditation_status = 'ACCREDITED') >= 4
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO roll_call_entries (roll_call_id, profile_id)
    SELECT DISTINCT v_rc, p.id
    FROM registrations r
    JOIN profiles p ON p.id = r.profile_id
    JOIN squads s ON s.id = p.squad_id
    WHERE r.event_id = p_event_id AND r.kind IN ('regular', 'half_marathon')
      AND p.accreditation_status = 'ACCREDITED' AND s.payment_status = 'VERIFIED'
      AND NOT EXISTS (SELECT 1 FROM roll_call_entries x WHERE x.roll_call_id = v_rc AND x.substituted_for = p.id)
    ON CONFLICT DO NOTHING;
  END IF;
  GET DIAGNOSTICS v_added = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'roll_call_id', v_rc, 'added', v_added);
END;
$$;

-- Same lock-down as 0049 (service role only)
REVOKE EXECUTE ON FUNCTION open_roll_call(UUID, TEXT, UUID) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION open_roll_call(UUID, TEXT, UUID) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE EXECUTE ON FUNCTION open_roll_call(UUID, TEXT, UUID) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION open_roll_call(UUID, TEXT, UUID) TO service_role;
  END IF;
END $$;

COMMIT;

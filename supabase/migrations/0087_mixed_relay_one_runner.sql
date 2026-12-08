-- 0087 (8 Dec 2026, Day 2, user): Mixed 4x400m relay - a college team with even ONE registered
-- runner (not 4) is on the roll call and may report to the call room; it is no longer left out / DNS.
-- Reporting is unchanged: one scan of a nominated runner reports the team (0085).
-- Only these two functions; the 0086 draft (college-wide scan, championship scoring, team deletes)
-- is NOT applied. Replaces 0080's trigger and 0078's open_roll_call (as restored by 0085).
BEGIN;

CREATE OR REPLACE FUNCTION public.trg_call_room_requires_accreditation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_status TEXT;
  v_name TEXT;
  v_ok INTEGER;
  v_need INTEGER;
BEGIN
  IF NOT COALESCE(NEW.call_room_reported, FALSE) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.call_room_reported THEN
      RETURN NEW;
    END IF;
  END IF;
  IF NEW.profile_id IS NOT NULL THEN
    SELECT accreditation_status, sslc_name INTO v_status, v_name FROM profiles WHERE id = NEW.profile_id;
    IF v_status IS NULL OR v_status NOT IN ('ACCREDITED', 'REGISTERED') THEN
      RAISE EXCEPTION '% is withdrawn, so cannot report to the call room.', v_name;
    END IF;
  ELSIF NEW.relay_team_id IS NOT NULL THEN
    SELECT count(*) INTO v_ok
    FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id
    WHERE rm.relay_team_id = NEW.relay_team_id AND p.accreditation_status IN ('ACCREDITED', 'REGISTERED');
    -- Mixed relay (0087): a team with even one registered runner may report; no runner count
    v_need := CASE WHEN EXISTS (
      SELECT 1 FROM relay_teams rt JOIN events e ON e.id = rt.event_id
      WHERE rt.id = NEW.relay_team_id AND upper(e.code) = '4X400M-MIX'
    ) THEN 1 ELSE 4 END;
    IF v_ok < v_need THEN
      RAISE EXCEPTION 'This relay team has only % runner(s) not withdrawn; % needed to report.', v_ok, v_need;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.open_roll_call(p_event_id uuid, p_stage text, p_official_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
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
      -- Mixed relay (0087): a college with even ONE runner registered on the website is in
      AND (SELECT count(*) FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id
           WHERE rm.relay_team_id = rt.id AND p.accreditation_status IN ('ACCREDITED', 'REGISTERED'))
          >= (CASE WHEN upper((SELECT code FROM events WHERE id = p_event_id)) = '4X400M-MIX' THEN 1 ELSE 4 END)
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO roll_call_entries (roll_call_id, profile_id)
    SELECT DISTINCT v_rc, p.id
    FROM registrations r
    JOIN profiles p ON p.id = r.profile_id
    JOIN squads s ON s.id = p.squad_id
    WHERE r.event_id = p_event_id AND r.kind IN ('regular', 'half_marathon')
      AND p.accreditation_status IN ('ACCREDITED', 'REGISTERED') AND s.payment_status = 'VERIFIED'
      AND NOT EXISTS (SELECT 1 FROM roll_call_entries x WHERE x.roll_call_id = v_rc AND x.substituted_for = p.id)
    ON CONFLICT DO NOTHING;
  END IF;
  GET DIAGNOSTICS v_added = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'roll_call_id', v_rc, 'added', v_added);
END;
$function$
;

COMMIT;

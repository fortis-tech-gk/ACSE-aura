-- 0085 (7 Dec 2026): undo 0084. User decision the same evening: the Mixed 4x400m relay works
-- like every other relay — the team reports when ONE runner nominated on the website scans in,
-- and the team needs 4 nominated runners. Restores open_roll_call (0078) and the call room
-- trigger (0080) exactly, drops the per-round runner table, and removes the 5 empty teams 0084
-- created (none was used).
DROP FUNCTION IF EXISTS public.mixed_relay_scan(uuid, text, uuid, uuid);
DROP TABLE IF EXISTS public.mixed_relay_runners;

CREATE OR REPLACE FUNCTION public.trg_call_room_requires_accreditation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_status TEXT;
  v_name TEXT;
  v_ok INTEGER;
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
    IF v_ok < 4 THEN
      RAISE EXCEPTION 'This relay team has only % runner(s) not withdrawn; 4 are needed to report.', v_ok;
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
      AND (SELECT count(*) FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id
           WHERE rm.relay_team_id = rt.id AND p.accreditation_status IN ('ACCREDITED', 'REGISTERED')) >= 4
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

DROP FUNCTION IF EXISTS public.is_mixed_relay(uuid);

DELETE FROM relay_teams rt
USING squads s, colleges c, events e
WHERE s.id = rt.squad_id AND c.id = s.college_id AND e.id = rt.event_id
  AND e.code = '4X400M-MIX' AND c.code IN ('VCET', 'UBDTCE', 'MCEM', 'AMCCE', 'CMRIT')
  AND NOT EXISTS (SELECT 1 FROM relay_members rm WHERE rm.relay_team_id = rt.id)
  AND NOT EXISTS (SELECT 1 FROM heat_athletes ha WHERE ha.relay_team_id = rt.id)
  AND NOT EXISTS (SELECT 1 FROM roll_call_entries x WHERE x.relay_team_id = rt.id);

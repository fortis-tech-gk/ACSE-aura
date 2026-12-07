-- 0084 (7 Dec 2026): Mixed 4x400m relay is open (meet PED's decision for Day 2).
-- Any 4 athletes of a college may run it, nominated on the website or not, as long as there are
-- at most 2 men and 2 women. The runners are whoever scans their ID card at the call room for
-- that round (they may change between heats, semi-final and final).
--   * mixed_relay_runners: who scanned in for a college's team in a round.
--   * mixed_relay_scan(): checks the 4 / 2 men / 2 women limits and records the runner.
--   * The 4-nominated-runners check (0080 trigger, 0078 roll call) no longer applies to the mixed relay.
--   * Colleges on the photo finish start list without a mixed team get one (created on their men's squad).
-- Fees and the website nomination limits are unchanged.

CREATE TABLE IF NOT EXISTS public.mixed_relay_runners (
  relay_team_id UUID NOT NULL REFERENCES relay_teams(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  gender TEXT NOT NULL CHECK (gender IN ('men', 'women')),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  scanned_by UUID REFERENCES staff(id) ON DELETE SET NULL,
  PRIMARY KEY (relay_team_id, stage, profile_id)
);
ALTER TABLE public.mixed_relay_runners ENABLE ROW LEVEL SECURITY;
-- One team per athlete per round
CREATE UNIQUE INDEX IF NOT EXISTS mixed_relay_runners_one_team ON public.mixed_relay_runners (profile_id, stage);

CREATE OR REPLACE FUNCTION public.is_mixed_relay(p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql STABLE
AS $$ SELECT EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND category = 'relay' AND gender = 'mixed') $$;

-- Records an athlete as a runner of their college's mixed relay team in this round.
-- Returns {relay_team_id, already, runners, men, women, college}.
CREATE OR REPLACE FUNCTION public.mixed_relay_scan(p_event_id uuid, p_stage text, p_profile_id uuid, p_official_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  r_p RECORD;
  v_team UUID;
  v_men INTEGER;
  v_women INTEGER;
  v_names TEXT;
  v_already BOOLEAN := FALSE;
BEGIN
  IF NOT is_mixed_relay(p_event_id) THEN
    RAISE EXCEPTION 'Not the mixed relay.';
  END IF;
  SELECT p.id, p.sslc_name, p.accreditation_status, s.gender, s.college_id, c.code AS college
    INTO r_p
  FROM profiles p JOIN squads s ON s.id = p.squad_id JOIN colleges c ON c.id = s.college_id
  WHERE p.id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Athlete not found.';
  END IF;
  IF r_p.accreditation_status NOT IN ('ACCREDITED', 'REGISTERED') THEN
    RAISE EXCEPTION '% is withdrawn, so cannot run.', r_p.sslc_name;
  END IF;

  SELECT rt.id INTO v_team
  FROM relay_teams rt JOIN squads s ON s.id = rt.squad_id
  WHERE rt.event_id = p_event_id AND s.college_id = r_p.college_id;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% has no mixed relay team on the start list. Ask the meet office.', r_p.college;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mixed_relay_' || v_team::text || '_' || p_stage));

  IF EXISTS (SELECT 1 FROM mixed_relay_runners WHERE profile_id = p_profile_id AND stage = p_stage AND relay_team_id = v_team) THEN
    v_already := TRUE;
  ELSE
    SELECT count(*) FILTER (WHERE gender = 'men'), count(*) FILTER (WHERE gender = 'women'),
           string_agg(p.sslc_name, ', ' ORDER BY m.scanned_at)
      INTO v_men, v_women, v_names
    FROM mixed_relay_runners m JOIN profiles p ON p.id = m.profile_id
    WHERE m.relay_team_id = v_team AND m.stage = p_stage;
    IF v_men + v_women >= 4 THEN
      RAISE EXCEPTION '% already has 4 runners: %. To change one, set the team back to not present and scan the 4 again.', r_p.college, v_names;
    END IF;
    IF r_p.gender = 'men' AND v_men >= 2 THEN
      RAISE EXCEPTION '% already has 2 men: %. The other 2 runners must be women.', r_p.college, v_names;
    END IF;
    IF r_p.gender = 'women' AND v_women >= 2 THEN
      RAISE EXCEPTION '% already has 2 women: %. The other 2 runners must be men.', r_p.college, v_names;
    END IF;
    INSERT INTO mixed_relay_runners (relay_team_id, stage, profile_id, gender, scanned_by)
    VALUES (v_team, p_stage, p_profile_id, r_p.gender, p_official_id);
  END IF;

  SELECT count(*) FILTER (WHERE gender = 'men'), count(*) FILTER (WHERE gender = 'women')
    INTO v_men, v_women
  FROM mixed_relay_runners WHERE relay_team_id = v_team AND stage = p_stage;
  RETURN jsonb_build_object('relay_team_id', v_team, 'already', v_already, 'runners', v_men + v_women,
                            'men', v_men, 'women', v_women, 'college', r_p.college);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.mixed_relay_scan(uuid, text, uuid, uuid) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.mixed_relay_scan(uuid, text, uuid, uuid) TO service_role;
  END IF;
END $$;

-- 0080 trigger: the mixed relay team reports with its scanned runners, not 4 nominated ones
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
    IF EXISTS (SELECT 1 FROM relay_teams rt WHERE rt.id = NEW.relay_team_id AND is_mixed_relay(rt.event_id)) THEN
      RETURN NEW;
    END IF;
    SELECT count(*) INTO v_ok
    FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id
    WHERE rm.relay_team_id = NEW.relay_team_id AND p.accreditation_status IN ('ACCREDITED', 'REGISTERED');
    IF v_ok < 4 THEN
      RAISE EXCEPTION 'This relay team has only % runner(s) not withdrawn; 4 are needed to report.', v_ok;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- 0078 roll call: the mixed relay takes every team of a paid college that is on the start list
-- (premade heats of the round), or, with no start list loaded, every team of a paid college.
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

  SELECT id, name, category, gender INTO r_event FROM events WHERE id = p_event_id;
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
  IF r_event.category = 'relay' AND r_event.gender = 'mixed' THEN
    INSERT INTO roll_call_entries (roll_call_id, relay_team_id)
    SELECT v_rc, rt.id
    FROM relay_teams rt JOIN squads s ON s.id = rt.squad_id
    WHERE rt.event_id = p_event_id AND s.payment_status = 'VERIFIED'
      AND (NOT EXISTS (SELECT 1 FROM heats h WHERE h.event_id = p_event_id AND h.stage = p_stage AND h.premade)
           OR EXISTS (SELECT 1 FROM heat_athletes ha JOIN heats h ON h.id = ha.heat_id
                      WHERE h.event_id = p_event_id AND h.stage = p_stage AND ha.relay_team_id = rt.id))
    ON CONFLICT DO NOTHING;
  ELSIF r_event.category = 'relay' THEN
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
$function$;

-- Colleges on the Day 2 start list with no mixed team yet (team on the men's squad)
INSERT INTO relay_teams (squad_id, event_id)
SELECT s.id, e.id
FROM colleges c JOIN squads s ON s.college_id = c.id AND s.gender = 'men'
CROSS JOIN events e
WHERE e.code = '4X400M-MIX' AND c.code IN ('VCET', 'UBDTCE', 'MCEM', 'AMCCE', 'CMRIT')
  AND NOT EXISTS (SELECT 1 FROM relay_teams rt JOIN squads s2 ON s2.id = rt.squad_id
                  WHERE rt.event_id = e.id AND s2.college_id = c.id);

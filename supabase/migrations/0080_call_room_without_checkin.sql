-- 0080 (7 Dec 2026): follow-up to 0078. Athletes whose college has not checked in may report to the
-- call room (closing the roll call failed: "… is not accredited, so cannot report to the call room").
-- Now only WITHDRAWN athletes are refused; relay teams need 4 runners who are not withdrawn.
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

-- 0088 (8 Dec 2026, Day 2, user): Mixed 4x400m running order is M-W-M-W
-- (leg 1 man, leg 2 woman, leg 3 man, leg 4 woman); it was W-M-W-M.
--   * relay_leg_genders: legs 1 and 3 men, legs 2 and 4 women.
--   * ped_set_relay_runners / swap_relay_runner: only the error message's man/woman flipped.
--   * Line-ups already set: legs 1<->2 and 3<->4 swapped, so the same runners stay in, in the new order.
BEGIN;

CREATE OR REPLACE FUNCTION public.relay_leg_genders(p_is_mixed boolean, p_leg integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE WHEN NOT p_is_mixed THEN NULL WHEN p_leg IN (1, 3) THEN 'men' ELSE 'women' END;
$function$;

CREATE OR REPLACE FUNCTION public.ped_set_relay_runners(p_college_id uuid, p_relay_team_id uuid, p_runner_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  r_team RECORD;
  v_is_mixed BOOLEAN;
  v_leg INT;
  v_pid UUID;
  v_gender TEXT;
  v_status TEXT;
  v_members INT;
BEGIN
  SELECT t.id, t.event_id, e.name AS event_name, e.code, s.college_id INTO r_team
  FROM relay_teams t JOIN events e ON e.id = t.event_id JOIN squads s ON s.id = t.squad_id
  WHERE t.id = p_relay_team_id
  FOR UPDATE OF t;
  IF NOT FOUND OR r_team.college_id <> p_college_id THEN
    RAISE EXCEPTION 'Relay team not found for your college.';
  END IF;
  v_is_mixed := upper(r_team.code) = '4X400M-MIX';

  PERFORM ped_assert_before_deadline(r_team.event_id, r_team.event_name);

  IF p_runner_ids IS NULL OR array_length(p_runner_ids, 1) IS DISTINCT FROM 4 THEN
    RAISE EXCEPTION 'Choose exactly 4 runners.';
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(p_runner_ids) x) <> 4 THEN
    RAISE EXCEPTION 'The same athlete cannot run two legs.';
  END IF;
  SELECT count(*) INTO v_members FROM relay_members WHERE relay_team_id = p_relay_team_id;
  IF v_members < 4 THEN
    RAISE EXCEPTION 'This team has only % nominated athletes; it needs at least 4.', v_members;
  END IF;

  FOR v_leg IN 1..4 LOOP
    v_pid := p_runner_ids[v_leg];
    SELECT s.gender, p.accreditation_status INTO v_gender, v_status
    FROM relay_members m JOIN profiles p ON p.id = m.profile_id JOIN squads s ON s.id = p.squad_id
    WHERE m.relay_team_id = p_relay_team_id AND m.profile_id = v_pid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Every runner must be nominated for this relay.';
    END IF;
    IF v_status = 'WITHDrAWN' THEN
      RAISE EXCEPTION 'A withdrawn athlete cannot run.';
    END IF;
    IF v_is_mixed AND v_gender IS DISTINCT FROM relay_leg_genders(TRUE, v_leg) THEN
      RAISE EXCEPTION 'Mixed relay leg % must be run by a %.', v_leg, CASE WHEN v_leg IN (1, 3) THEN 'man' ELSE 'woman' END;
    END IF;
  END LOOP;

  -- Re-arrange: everyone to reserve, then the 4 runners onto their legs (the composition check
  -- would see 6 reserves in between; the end state is 4 runners + at most 2 reserves)
  PERFORM set_config('aura.relay_swap', 'on', true);
  UPDATE relay_members SET is_reserve = TRUE, leg_order = NULL WHERE relay_team_id = p_relay_team_id;
  FOR v_leg IN 1..4 LOOP
    UPDATE relay_members SET is_reserve = FALSE, leg_order = v_leg
    WHERE relay_team_id = p_relay_team_id AND profile_id = p_runner_ids[v_leg];
  END LOOP;
  PERFORM set_config('aura.relay_swap', 'off', true);

  INSERT INTO ped_change_log (college_id, event_id, kind, details)
  VALUES (p_college_id, r_team.event_id, 'RELAY_RUNNERS', jsonb_build_object(
    'relay_team_id', p_relay_team_id, 'runners', to_jsonb(p_runner_ids)));

  RETURN jsonb_build_object('success', true, 'event', r_team.event_name, 'relayTeamId', p_relay_team_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.swap_relay_runner(p_relay_team_id uuid, p_leg_order integer, p_reserve_profile_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  r_team RECORD;
  r_leg RECORD;
  r_reserve RECORD;
BEGIN
  -- The swap moves one runner out and one in; between the two UPDATEs the team briefly has 3 reserves.
  -- Tell the composition check this is a swap (transaction-local) so a full 4 + 2 team can be substituted.
  PERFORM set_config('aura.relay_swap', 'on', true);
  IF p_leg_order NOT BETWEEN 1 AND 4 THEN
    RAISE EXCEPTION 'Leg must be 1 to 4.';
  END IF;

  SELECT rt.id, e.code AS event_code INTO r_team
  FROM relay_teams rt JOIN events e ON e.id = rt.event_id
  WHERE rt.id = p_relay_team_id
  FOR UPDATE OF rt;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relay team not found.';
  END IF;

  SELECT rm.id, rm.profile_id, s.gender INTO r_leg
  FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id JOIN squads s ON s.id = p.squad_id
  WHERE rm.relay_team_id = p_relay_team_id AND rm.leg_order = p_leg_order AND rm.is_reserve = FALSE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No runner is set for leg %.', p_leg_order;
  END IF;

  SELECT rm.id, rm.profile_id, s.gender, p.accreditation_status INTO r_reserve
  FROM relay_members rm JOIN profiles p ON p.id = rm.profile_id JOIN squads s ON s.id = p.squad_id
  WHERE rm.relay_team_id = p_relay_team_id AND rm.profile_id = p_reserve_profile_id AND rm.is_reserve = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only a registered reserve of this team can come in.';
  END IF;
  IF r_reserve.accreditation_status = 'WITHDrAWN' THEN
    RAISE EXCEPTION 'This reserve has been withdrawn.';
  END IF;

  -- Mixed 4x400m: legs 1 and 3 men, legs 2 and 4 women (0088)
  IF upper(r_team.event_code) = '4X400M-MIX' AND lower(r_reserve.gender) <> lower(r_leg.gender) THEN
    RAISE EXCEPTION 'Mixed relay leg % must be run by a %.', p_leg_order, CASE WHEN p_leg_order IN (1, 3) THEN 'man' ELSE 'woman' END;
  END IF;

  UPDATE relay_members SET is_reserve = TRUE, leg_order = NULL WHERE id = r_leg.id;
  UPDATE relay_members SET is_reserve = FALSE, leg_order = p_leg_order WHERE id = r_reserve.id;

  RETURN jsonb_build_object(
    'success', true,
    'relay_team_id', p_relay_team_id,
    'leg_order', p_leg_order,
    'in_profile_id', r_reserve.profile_id,
    'out_profile_id', r_leg.profile_id
  );
END;
$function$;

DROP INDEX public.uq_relay_members_team_leg;
UPDATE relay_members rm SET leg_order = CASE rm.leg_order WHEN 1 THEN 2 WHEN 2 THEN 1 WHEN 3 THEN 4 WHEN 4 THEN 3 END
FROM relay_teams rt JOIN events e ON e.id = rt.event_id
WHERE rt.id = rm.relay_team_id AND upper(e.code) = '4X400M-MIX' AND rm.leg_order IS NOT NULL;
CREATE UNIQUE INDEX uq_relay_members_team_leg ON public.relay_members USING btree (relay_team_id, leg_order) WHERE (leg_order IS NOT NULL);

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM relay_members rm JOIN relay_teams rt ON rt.id = rm.relay_team_id JOIN events e ON e.id = rt.event_id
    JOIN profiles p ON p.id = rm.profile_id JOIN squads s ON s.id = p.squad_id
    WHERE upper(e.code) = '4X400M-MIX' AND rm.leg_order IS NOT NULL AND s.gender <> relay_leg_genders(TRUE, rm.leg_order)
  ) THEN RAISE EXCEPTION 'a mixed relay leg has the wrong gender after the swap'; END IF;
END $$;

COMMIT;

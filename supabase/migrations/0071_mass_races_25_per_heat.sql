-- 0071: 800m to 10000m are mass races of at most 25 athletes per heat; the call room sets the heats
-- (with the referee) before "Prepare heats". The 20km walk and the half marathon are always one race
-- with everyone, so they leave the referee split.
-- Apply by hand with psql (staging first).

BEGIN;

CREATE OR REPLACE FUNCTION public.is_referee_split_event(p_code text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT upper(COALESCE(p_code, '')) ~ '^(800M|1500M|3000|5000M|10000M)'
$function$;

UPDATE events SET max_lanes = 25 WHERE upper(code) ~ '^(800M|1500M|3000|5000M|10000M)';

COMMIT;

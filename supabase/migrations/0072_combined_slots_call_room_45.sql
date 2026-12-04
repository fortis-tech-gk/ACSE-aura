-- 0072 (4 Dec 2026, user request):
--   1. Decathlon / heptathlon disciplines get their own time slots over two days, from the official
--      order of events (the public schedule, frontend/web/src/app/ScheduleView.tsx).
--      They live in their own table, combined_event_slots, NOT in schedule_items: a combined event is
--      still ONE heat linked to its one schedule_items row (the first discipline), so the heat draw,
--      call room, progression and PED alerts work exactly as before. The slots are shown to the
--      athletes (one entry + reminders per discipline) and on the admin schedule.
--   2. Call room is 45 minutes before the start for every event (was 30), matching the rules.
-- Sessions are found by name, so this works on staging (whose dates may be moved for a test) too.
-- Safe to re-run. Apply by hand with psql (staging first), then add the history row on production.

BEGIN;

CREATE TABLE IF NOT EXISTS public.combined_event_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,                 -- discipline number (1 = first, same as combined_disciplines.seq)
  discipline TEXT NOT NULL,             -- "100m", "Long Jump", …
  session_id UUID NOT NULL REFERENCES public.schedule_sessions(id) ON DELETE CASCADE,
  scheduled_time TIME NOT NULL,
  call_room_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (event_id, seq)
);
ALTER TABLE public.combined_event_slots ENABLE ROW LEVEL SECURITY;

-- Official slots: decathlon and heptathlon Day 1 = "Day 2" of the meet, Day 2 = "Day 3" of the meet
WITH slots(event_code, seq, discipline, session_name, t) AS (
  VALUES
    ('DEC-M', 1, '100m',          'Day 2 — Morning',   '08:50'),
    ('DEC-M', 2, 'Long Jump',     'Day 2 — Morning',   '09:45'),
    ('DEC-M', 3, 'Shot Put',      'Day 2 — Morning',   '11:00'),
    ('DEC-M', 4, 'High Jump',     'Day 2 — Afternoon', '14:30'),
    ('DEC-M', 5, '400m',          'Day 2 — Afternoon', '17:20'),
    ('DEC-M', 6, '110m Hurdles',  'Day 3 — Morning',   '08:30'),
    ('DEC-M', 7, 'Discus Throw',  'Day 3 — Morning',   '10:15'),
    ('DEC-M', 8, 'Pole Vault',    'Day 3 — Morning',   '11:15'),
    ('DEC-M', 9, 'Javelin Throw', 'Day 3 — Afternoon', '15:00'),
    ('DEC-M', 10, '1500m',        'Day 3 — Afternoon', '16:30'),
    ('HEP-W', 1, '100m Hurdles',  'Day 2 — Morning',   '10:00'),
    ('HEP-W', 2, 'High Jump',     'Day 2 — Morning',   '11:00'),
    ('HEP-W', 3, 'Shot Put',      'Day 2 — Afternoon', '15:15'),
    ('HEP-W', 4, '200m',          'Day 2 — Afternoon', '17:00'),
    ('HEP-W', 5, 'Long Jump',     'Day 3 — Morning',   '09:00'),
    ('HEP-W', 6, 'Javelin Throw', 'Day 3 — Morning',   '10:45'),
    ('HEP-W', 7, '800m',          'Day 3 — Afternoon', '16:00')
)
INSERT INTO public.combined_event_slots (event_id, seq, discipline, session_id, scheduled_time, call_room_time)
SELECT e.id, s.seq, s.discipline, ss.id, s.t::time, s.t::time - interval '45 minutes'
FROM slots s
JOIN public.events e ON upper(e.code) = s.event_code
JOIN public.schedule_sessions ss ON ss.session_name = s.session_name
ON CONFLICT (event_id, seq) DO UPDATE
  SET discipline = EXCLUDED.discipline, session_id = EXCLUDED.session_id,
      scheduled_time = EXCLUDED.scheduled_time, call_room_time = EXCLUDED.call_room_time;

-- Call room 45 minutes before the start, every event (the decathlon / heptathlon slot rows above already are)
UPDATE public.schedule_items
SET call_room_time = scheduled_time - interval '45 minutes'
WHERE scheduled_time IS NOT NULL;

-- Sessions end no earlier than their last discipline slot (display only)
UPDATE public.schedule_sessions ss
SET end_time = x.last_t + interval '30 minutes'
FROM (SELECT session_id, max(scheduled_time) AS last_t FROM public.combined_event_slots GROUP BY 1) x
WHERE x.session_id = ss.id AND (ss.end_time IS NULL OR ss.end_time < x.last_t + interval '30 minutes');

COMMIT;

NOTIFY pgrst, 'reload schema';

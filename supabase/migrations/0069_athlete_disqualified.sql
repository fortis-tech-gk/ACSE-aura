-- 0069: label for an athlete disqualified by the meet director (shown as "DSQ").
-- Additive only. The athlete is also withdrawn (accreditation_status WITHDrAWN), so every existing
-- scanner, heat, meal and list rule already treats them as out; this just records why and lets
-- screens and exports show "DSQ" next to the name.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS disqualified_reason TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS disqualified_at TIMESTAMPTZ;
NOTIFY pgrst, 'reload schema';

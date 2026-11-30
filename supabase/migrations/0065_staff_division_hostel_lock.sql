-- 0065: a staff login can be tied to one VTU division (accreditation desks) or one hostel (wardens).
--   staff.division  - accreditation_volunteer only scans athletes of colleges in this division
--                     (colleges.region); NULL = no restriction (the old behaviour).
--   staff.hostel_id - warden only checks in athletes allotted to this hostel
--                     (hostel_allocations); NULL = no restriction.
-- Referee scope already exists (staff.scope_event_ids). Safe to re-run. Apply by hand with psql.
BEGIN;
ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS division TEXT;
ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES public.hostels(id) ON DELETE SET NULL;
COMMIT;
NOTIFY pgrst, 'reload schema';

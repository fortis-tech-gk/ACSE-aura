-- 9 Dec 2026: the meet feedback form (/feedback) also takes answers from volunteers and supporting staff.
ALTER TABLE public.meet_feedback DROP CONSTRAINT IF EXISTS meet_feedback_role_check;
ALTER TABLE public.meet_feedback ADD CONSTRAINT meet_feedback_role_check
  CHECK (role IN ('ATHLETE', 'TEAM_MANAGER', 'OFFICIAL', 'VOLUNTEER', 'SUPPORT_STAFF'));

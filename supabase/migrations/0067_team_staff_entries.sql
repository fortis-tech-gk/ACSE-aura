-- =============================================================================
-- 0067: Team staff details from a public form (02-12-2026)
--
-- A college's PEDs, team managers, coaches, physios, ... fill in their own
-- details on the public page /team-staff (no login): name, college, role,
-- blood group and a passport photo. The meet office sees them on
-- /admin/team-staff.
--
-- Kept apart from `delegates` on purpose: a delegate row is a live food /
-- hostel pass, and an open form must not be able to issue one. The meet office
-- decides what to do with these entries.
--
-- Photos go to the PRIVATE bucket 'athlete-photos' under team-staff/...;
-- pages show them through signed links.
--
-- Safe to re-run.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS team_staff_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 80),
  -- "Physical Education Director", "Team Manager", "Coach", ... or what they typed for "Other"
  designation TEXT NOT NULL CHECK (length(btrim(designation)) BETWEEN 2 AND 60),
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-')),
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL,
  -- Client IP of the submission (spam limit); never shown on any page
  submitted_ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- An early staging draft had a "comes with" (squad) column; the form no longer asks it
ALTER TABLE team_staff_entries DROP COLUMN IF EXISTS squad_scope;
ALTER TABLE team_staff_entries ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';

-- Submitting the same person twice updates the entry instead of adding a second one
CREATE UNIQUE INDEX IF NOT EXISTS uq_team_staff_person
  ON team_staff_entries (college_id, upper(btrim(full_name)));
CREATE INDEX IF NOT EXISTS idx_team_staff_ip_time ON team_staff_entries (submitted_ip, created_at);

-- Only the server (service role) reads or writes this table
ALTER TABLE team_staff_entries ENABLE ROW LEVEL SECURITY;

COMMIT;

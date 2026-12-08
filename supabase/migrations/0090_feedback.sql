-- 0090: feedback forms (8 Dec 2026).
--   meet_feedback  Dr. ACS "how did the meet go" form, public page /feedback (no login).
--   app_feedback   ACS AURA x Fortis app feedback from athletes and college PEDs
--                  (athletes app, /athlete/feedback on the website, /feedback-ped).
--                  One answer per athlete and one per college PED login; sending again updates it.
-- Both are written only by the server (service role): RLS on, no policies.
-- push_broadcasts.open_screen gains 'feedback' (a tap opens the app feedback form).
BEGIN;

CREATE TABLE IF NOT EXISTS meet_feedback (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  college       TEXT NOT NULL CHECK (length(college) BETWEEN 1 AND 200),
  usn           TEXT CHECK (usn IS NULL OR length(usn) <= 40),
  events        TEXT CHECK (events IS NULL OR length(events) <= 300),
  contact       TEXT CHECK (contact IS NULL OR length(contact) <= 120),
  role          TEXT NOT NULL CHECK (role IN ('ATHLETE', 'TEAM_MANAGER', 'OFFICIAL')),
  days          SMALLINT[] NOT NULL DEFAULT '{}',
  -- { "<area key>": 1..5 } — a row left blank is simply missing
  ratings       JSONB NOT NULL DEFAULT '{}'::jsonb,
  liked         TEXT CHECK (liked IS NULL OR length(liked) <= 2000),
  problem       TEXT CHECK (problem IS NULL OR length(problem) <= 2000),
  delays        TEXT CHECK (delays IS NULL OR length(delays) <= 2000),
  thanks        TEXT CHECK (thanks IS NULL OR length(thanks) <= 2000),
  ip_hash       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meet_feedback_created_idx ON meet_feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS meet_feedback_ip_idx ON meet_feedback (ip_hash, created_at DESC);
ALTER TABLE meet_feedback ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS app_feedback (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  respondent    TEXT NOT NULL CHECK (respondent IN ('ATHLETE', 'PED')),
  profile_id    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  college_id    UUID REFERENCES colleges(id) ON DELETE SET NULL,
  platform      TEXT CHECK (platform IS NULL OR platform IN ('android', 'ios', 'web')),
  ratings       JSONB NOT NULL DEFAULT '{}'::jsonb,
  would_use     TEXT CHECK (would_use IS NULL OR would_use IN ('YES', 'MAYBE', 'NO')),
  liked         TEXT CHECK (liked IS NULL OR length(liked) <= 2000),
  improve       TEXT CHECK (improve IS NULL OR length(improve) <= 2000),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((respondent = 'ATHLETE' AND profile_id IS NOT NULL) OR (respondent = 'PED' AND college_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS app_feedback_athlete_uq ON app_feedback (profile_id) WHERE respondent = 'ATHLETE';
CREATE UNIQUE INDEX IF NOT EXISTS app_feedback_ped_uq ON app_feedback (college_id) WHERE respondent = 'PED';
ALTER TABLE app_feedback ENABLE ROW LEVEL SECURITY;

ALTER TABLE push_broadcasts DROP CONSTRAINT IF EXISTS push_broadcasts_open_screen_check;
ALTER TABLE push_broadcasts
  ADD CONSTRAINT push_broadcasts_open_screen_check
  CHECK (open_screen IS NULL OR open_screen IN ('order-of-events', 'events', 'feedback'));

COMMIT;

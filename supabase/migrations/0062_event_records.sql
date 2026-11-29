-- =============================================================================
-- 0062: VTU and National records per event, shown on the public results page.
-- One row per (event code, kind). `mark` is seconds (track), metres (field) or points (combined).
-- `history` keeps every earlier holder when a record is replaced. Safe to re-run.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.event_records (
  event_code TEXT NOT NULL,                       -- events.code, e.g. '100M-M'
  kind       TEXT NOT NULL CHECK (kind IN ('VTU', 'NATIONAL')),
  mark       NUMERIC NOT NULL,
  holder     TEXT,
  college    TEXT,
  year       INTEGER,
  meet       TEXT,                                 -- e.g. '27th VTU Meet'
  history    JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_code, kind)
);
ALTER TABLE public.event_records ENABLE ROW LEVEL SECURITY;

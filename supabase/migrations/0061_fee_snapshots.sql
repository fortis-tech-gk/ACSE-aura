-- =============================================================================
-- 0061: fee snapshot taken just before the 30 Nov 2026 00:00 IST late-fine cutoff
-- One row per college: entry fee and money received at that moment. A college whose snapshot
-- shows it fully paid is never charged the late fine, even if it adds entries afterwards.
-- Written by frontend/web/scripts/fee-snapshot.ts. Safe to re-run.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.fee_snapshots (
  college_id    UUID PRIMARY KEY REFERENCES public.colleges(id) ON DELETE CASCADE,
  college_code  TEXT NOT NULL,
  men_athletes  INTEGER NOT NULL DEFAULT 0,
  women_athletes INTEGER NOT NULL DEFAULT 0,
  entry_fee     INTEGER NOT NULL DEFAULT 0,
  paid_verified INTEGER NOT NULL DEFAULT 0,
  paid_pending  INTEGER NOT NULL DEFAULT 0,
  paid_total    INTEGER NOT NULL DEFAULT 0,
  fully_paid    BOOLEAN NOT NULL DEFAULT FALSE,
  taken_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fee_snapshots ENABLE ROW LEVEL SECURITY;

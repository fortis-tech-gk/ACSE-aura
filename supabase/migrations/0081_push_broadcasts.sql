-- 0081: admin "Send notification" (7 Dec 2026).
-- The admin website queues a message here; the API (which holds the push keys) sends it to the
-- AURA Athletes devices in device_push_tokens. The website kicks the API right after queueing, and
-- the per-minute PED alert tick picks up anything still PENDING. A row is claimed by flipping
-- PENDING -> SENDING, so several API instances never send it twice.
BEGIN;

CREATE TABLE IF NOT EXISTS push_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 400),
  -- ALL = every AURA Athletes device, ATHLETES = athlete logins, PEDS = college PED logins
  audience TEXT NOT NULL DEFAULT 'ALL' CHECK (audience IN ('ALL', 'ATHLETES', 'PEDS')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENDING', 'SENT', 'FAILED')),
  device_count INTEGER,
  sent_count INTEGER,
  error TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS push_broadcasts_pending_idx ON push_broadcasts (created_at) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS push_broadcasts_created_idx ON push_broadcasts (created_at DESC);

-- service_role only (website server actions + API)
ALTER TABLE push_broadcasts ENABLE ROW LEVEL SECURITY;

COMMIT;

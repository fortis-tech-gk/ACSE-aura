-- 0089: admin "Send notification" can say which screen a tap opens (8 Dec 2026).
-- NULL = default (app opens normally; website opens the pass). The API puts it in the push data
-- as `screen`; the athletes app (OTA) and the website's service worker open that screen on tap.
BEGIN;

ALTER TABLE push_broadcasts
  ADD COLUMN IF NOT EXISTS open_screen TEXT
  CHECK (open_screen IS NULL OR open_screen IN ('order-of-events', 'events'));

COMMIT;

-- One-off data fix, run by the owner in the Supabase SQL editor, never by a deploy.
-- The Founding 100 offer gives Pro free for three calendar months. Shops granted before the change
-- on 14 December 2026 got six months; this cuts any free period longer than three months back to
-- three months from the day it started, and moves the Founding price lock to a year after that.
-- Safe to run more than once: a second run changes nothing. It ends by showing every Founding shop.
-- The shop's own row (the "free till" date in the apps) follows when its owner next opens Plan and billing.

BEGIN;
SET LOCAL TIME ZONE 'UTC';

UPDATE vm.subscription
   SET period_end = period_start + interval '3 months',
       price_lock_until = period_start + interval '3 months' + interval '365 days',
       updated_at = now()
 WHERE founding
   AND plan = 'pro'
   AND status = 'trialing'
   AND period_end > period_start + interval '3 months';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM vm.subscription
     WHERE founding AND status = 'trialing' AND period_end > period_start + interval '3 months'
  ) THEN
    RAISE EXCEPTION 'A Founding free period is still longer than three months, nothing was changed';
  END IF;
END $$;

COMMIT;

SELECT shop_id, plan, status, period_start, period_end, price_lock_until,
       period_end <= period_start + interval '3 months' AS three_months_or_less
  FROM vm.subscription
 WHERE founding
 ORDER BY period_start;

-- Pay-at-counter orders a customer cancels before the shop accepts them are recorded too, so
-- someone who places and cancels again and again ends up paying when ordering (server/trust.ts,
-- docs/fees-and-trust.md): three such cancels count as one strike. Safe to run more than once.
ALTER TABLE vm.customer_mark DROP CONSTRAINT IF EXISTS customer_mark_kind_check;
ALTER TABLE vm.customer_mark ADD CONSTRAINT customer_mark_kind_check CHECK (kind IN ('done', 'no_show', 'late_cancel', 'cancel'));

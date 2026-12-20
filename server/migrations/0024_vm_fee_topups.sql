-- Order fee balance top-ups paid online through VyapaarMate's own payment gateway (Cashfree). The id
-- ("ft_…") is also the gateway's order id. A paid top-up adds to vm.fee_ledger once and gets its own
-- GST invoice (series VMF); top-ups recorded by the team by hand stay in vm.billing_claim as before.
CREATE TABLE vm.fee_topup (
  id           text        PRIMARY KEY,
  shop_id      text        NOT NULL,
  account_id   text,
  amount_paise integer     NOT NULL CHECK (amount_paise > 0),
  provider     text        NOT NULL,
  provider_ref text,
  status       text        NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'expired', 'cancelled')),
  payment_ref  text,
  failure      text,
  invoice_id   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  paid_at      timestamptz
);
CREATE INDEX fee_topup_shop ON vm.fee_topup (shop_id, created_at DESC);
CREATE INDEX fee_topup_open ON vm.fee_topup (created_at) WHERE status = 'created';
ALTER TABLE vm.fee_topup ENABLE ROW LEVEL SECURITY;

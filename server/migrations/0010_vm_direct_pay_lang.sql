-- Plans paid straight to VyapaarMate (UPI, bank transfer, cash or cheque) and recorded by the team
-- (server/billing/direct.ts). Safe to run more than once.

ALTER TABLE vm.billing_order ADD COLUMN IF NOT EXISTS received_via  text CHECK (received_via IN ('upi', 'bank', 'cash', 'cheque'));
ALTER TABLE vm.billing_order ADD COLUMN IF NOT EXISTS received_by   text;
ALTER TABLE vm.billing_order ADD COLUMN IF NOT EXISTS received_note text;
ALTER TABLE vm.billing_order ADD COLUMN IF NOT EXISTS received_at   timestamptz;
CREATE INDEX IF NOT EXISTS billing_order_manual_ref ON vm.billing_order (payment_ref) WHERE provider = 'manual';

-- An owner saying they paid us directly, until the team checks the bank.
CREATE TABLE IF NOT EXISTS vm.billing_claim (
  id               text        PRIMARY KEY,
  shop_id          text        NOT NULL,
  account_id       text,
  plan             text        NOT NULL CHECK (plan IN ('growth', 'pro')),
  cycle            text        NOT NULL CHECK (cycle IN ('month', 'year')),
  periods          integer     NOT NULL DEFAULT 1 CHECK (periods BETWEEN 1 AND 24),
  amount_paise     integer     NOT NULL CHECK (amount_paise > 0),
  via              text        NOT NULL CHECK (via IN ('upi', 'bank', 'cash', 'cheque')),
  ref              text        NOT NULL DEFAULT '',
  note             text,
  status           text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'rejected')),
  reason           text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  decided_at       timestamptz,
  decided_by       text,
  billing_order_id text
);
CREATE INDEX IF NOT EXISTS billing_claim_open ON vm.billing_claim (created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS billing_claim_shop ON vm.billing_claim (shop_id, created_at DESC);

-- The shared translation cache (server/i18n): each UI phrase is translated once for everyone.
CREATE TABLE IF NOT EXISTS vm.translation (
  lang       text        NOT NULL,
  source     text        NOT NULL,
  target     text        NOT NULL,
  origin     text        NOT NULL DEFAULT 'machine' CHECK (origin IN ('machine', 'team')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lang, source)
);

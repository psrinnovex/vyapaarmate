-- Plans, payments and invoices (docs/billing.md). The server owns all of this; shops see the result
-- through their shop row (plan, autoConfirm) and the billing API.

-- One subscription per shop. Free shops have a row too, so history and founding status live here.
CREATE TABLE vm.subscription (
  shop_id          text        PRIMARY KEY,
  plan             text        NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'growth', 'pro')),
  cycle            text        NOT NULL DEFAULT 'month' CHECK (cycle IN ('month', 'year')),
  -- trialing: Founding 100 free Pro; past_due: a renewal is late (grace period); active otherwise.
  status           text        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due')),
  founding         boolean     NOT NULL DEFAULT false,
  founding_region  text,
  -- The Founding Pro price stays locked until this time.
  price_lock_until timestamptz,
  period_start     timestamptz,
  period_end       timestamptz,
  -- What happens at period_end: renew, or move to next_plan (Free when cancelled).
  cancel_at_end    boolean     NOT NULL DEFAULT false,
  next_plan        text        CHECK (next_plan IN ('free', 'growth', 'pro')),
  next_cycle       text        CHECK (next_cycle IN ('month', 'year')),
  renewal          text        NOT NULL DEFAULT 'once' CHECK (renewal IN ('once', 'autopay')),
  mandate_ref      text,
  mandate_status   text        CHECK (mandate_status IN ('pending', 'active', 'paused', 'cancelled', 'failed')),
  addons           jsonb       NOT NULL DEFAULT '{}',
  next_addons      jsonb,
  -- Reminder keys already sent for the current period (for example "end-7").
  reminded         jsonb       NOT NULL DEFAULT '[]',
  grace_until      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_period_end ON vm.subscription (period_end) WHERE plan <> 'free';

-- A request to pay us: starting or changing a plan, renewing, or adding extras.
CREATE TABLE vm.billing_order (
  id           text        PRIMARY KEY,
  shop_id      text        NOT NULL,
  account_id   text,
  kind         text        NOT NULL CHECK (kind IN ('start', 'upgrade', 'renew', 'addons')),
  plan         text        NOT NULL CHECK (plan IN ('growth', 'pro')),
  cycle        text        NOT NULL CHECK (cycle IN ('month', 'year')),
  addons       jsonb       NOT NULL DEFAULT '{}',
  lines        jsonb       NOT NULL,
  base_paise   integer     NOT NULL,
  credit_paise integer     NOT NULL DEFAULT 0,
  gst_paise    integer     NOT NULL,
  total_paise  integer     NOT NULL CHECK (total_paise > 0),
  method       text        NOT NULL CHECK (method IN ('once', 'autopay')),
  provider     text        NOT NULL,
  provider_ref text,
  status       text        NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'expired', 'cancelled')),
  payment_ref  text,
  failure      text,
  billing      jsonb       NOT NULL DEFAULT '{}',
  period_start timestamptz,
  period_end   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  paid_at      timestamptz
);
CREATE INDEX billing_order_shop ON vm.billing_order (shop_id, created_at DESC);
CREATE INDEX billing_order_open ON vm.billing_order (created_at) WHERE status = 'created';

-- GST tax invoices and credit notes, numbered without gaps per financial year.
CREATE TABLE vm.invoice_counter (
  series text    PRIMARY KEY,
  last   integer NOT NULL DEFAULT 0
);
CREATE TABLE vm.invoice (
  id               text        PRIMARY KEY,
  number           text        NOT NULL UNIQUE,
  kind             text        NOT NULL DEFAULT 'invoice' CHECK (kind IN ('invoice', 'credit')),
  shop_id          text        NOT NULL,
  billing_order_id text        UNIQUE,
  issued_at        timestamptz NOT NULL DEFAULT now(),
  seller           jsonb       NOT NULL,
  buyer            jsonb       NOT NULL,
  lines            jsonb       NOT NULL,
  taxable_paise    integer     NOT NULL,
  cgst_paise       integer     NOT NULL DEFAULT 0,
  sgst_paise       integer     NOT NULL DEFAULT 0,
  igst_paise       integer     NOT NULL DEFAULT 0,
  total_paise      integer     NOT NULL,
  ref_invoice      text
);
CREATE INDEX invoice_shop ON vm.invoice (shop_id, issued_at DESC);

-- A shop's own payment gateway account (the Pro auto-confirm lane). The money is the shop's.
CREATE TABLE vm.gateway_account (
  shop_id      text        PRIMARY KEY,
  provider     text        NOT NULL,
  merchant_ref text,
  status       text        NOT NULL CHECK (status IN ('onboarding', 'active', 'suspended', 'disconnected')),
  detail       jsonb       NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- A customer paying a shop's order through the shop's gateway account.
CREATE TABLE vm.order_payment (
  id           text        PRIMARY KEY,
  shop_id      text        NOT NULL,
  order_id     text        NOT NULL,
  amount_paise integer     NOT NULL CHECK (amount_paise > 0),
  provider     text        NOT NULL,
  provider_ref text,
  status       text        NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'expired', 'refunding', 'refunded')),
  payment_ref  text,
  refund_ref   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  paid_at      timestamptz,
  refunded_at  timestamptz
);
CREATE INDEX order_payment_order ON vm.order_payment (order_id, created_at DESC);
CREATE INDEX order_payment_open ON vm.order_payment (created_at) WHERE status IN ('created', 'refunding');

-- The built-in test gateway (VM_PAYMENT_PROVIDER=sandbox): what a tester sees on its checkout page.
CREATE TABLE vm.sandbox_session (
  id         text        PRIMARY KEY,
  kind       text        NOT NULL CHECK (kind IN ('payment', 'mandate', 'charge', 'refund', 'merchant')),
  ref        text        NOT NULL,
  amount     integer,
  status     text        NOT NULL DEFAULT 'pending',
  detail     jsonb       NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

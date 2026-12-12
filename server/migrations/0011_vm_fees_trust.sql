-- Per-order fees from a prepaid balance (server/billing/fees.ts) and customers' record of collecting
-- what they order (server/trust.ts). Safe to run more than once.

CREATE TABLE IF NOT EXISTS vm.fee_account (
  shop_id       text        PRIMARY KEY,
  balance_paise integer     NOT NULL DEFAULT 0,
  open_orders   integer     NOT NULL DEFAULT 0,
  paused        boolean     NOT NULL DEFAULT false,
  warned        text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Every change to a balance: an order's fees (negative), a reversal, a top-up, the welcome credit,
-- or an adjustment by the team. The balance is the sum; each order is charged at most once.
CREATE TABLE IF NOT EXISTS vm.fee_ledger (
  id             text        PRIMARY KEY,
  shop_id        text        NOT NULL,
  order_id       text,
  kind           text        NOT NULL CHECK (kind IN ('order', 'reversal', 'topup', 'welcome', 'adjust')),
  amount_paise   integer     NOT NULL,
  customer_paise integer     NOT NULL DEFAULT 0,
  business_paise integer     NOT NULL DEFAULT 0,
  token          integer,
  note           text,
  ref            text,
  by_account     text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS fee_ledger_once ON vm.fee_ledger (order_id, kind) WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fee_ledger_welcome ON vm.fee_ledger (shop_id) WHERE kind = 'welcome';
CREATE INDEX IF NOT EXISTS fee_ledger_shop ON vm.fee_ledger (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fee_ledger_month ON vm.fee_ledger (created_at) WHERE kind IN ('order', 'reversal');

-- Top-ups claimed by owners use the plan payment claims, marked by purpose.
ALTER TABLE vm.billing_claim ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'plan' CHECK (purpose IN ('plan', 'fees'));
ALTER TABLE vm.billing_claim ALTER COLUMN plan DROP NOT NULL;
ALTER TABLE vm.billing_claim ALTER COLUMN cycle DROP NOT NULL;

-- What each customer (by verified phone) did with orders they would pay at the counter: collected,
-- not collected, cancelled late. Missed bookings at clinics are never recorded here.
CREATE TABLE IF NOT EXISTS vm.customer_mark (
  phone      text        NOT NULL,
  order_id   text        NOT NULL,
  shop_id    text        NOT NULL,
  kind       text        NOT NULL CHECK (kind IN ('done', 'no_show', 'late_cancel')),
  disputed   boolean     NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, kind)
);
CREATE INDEX IF NOT EXISTS customer_mark_phone ON vm.customer_mark (phone, created_at DESC);

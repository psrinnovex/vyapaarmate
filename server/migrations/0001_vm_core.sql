-- VyapaarMate v2 core: the VyapaarSync store, accounts and sessions.
-- Lives in its own schema ("vm") so Prisma, which manages "public" for the older app, never sees it.

CREATE SCHEMA IF NOT EXISTS vm;

-- Current rows, one per table and id, mirroring the sync model's tables (shops, items, orders...).
-- shop_id is the row's business ("platform" for rows that belong to none).
CREATE TABLE vm.row (
  tbl        text        NOT NULL,
  id         text        NOT NULL,
  shop_id    text        NOT NULL,
  data       jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tbl, id)
);
CREATE INDEX row_shop_idx ON vm.row (shop_id, tbl);
-- A customer's own orders and customer records, across shops.
CREATE INDEX row_phone_idx ON vm.row (tbl, (data->>'phone')) WHERE tbl IN ('orders', 'customers');
CREATE INDEX row_order_ref_idx ON vm.row (tbl, (data->>'orderId')) WHERE tbl IN ('payments', 'messages');
CREATE INDEX row_customer_ref_idx ON vm.row ((data->>'customerId')) WHERE tbl = 'messages';
-- Recent and open orders for counters and the team console.
CREATE INDEX row_orders_time_idx ON vm.row (shop_id, ((data->>'createdAt')::bigint) DESC) WHERE tbl = 'orders';
CREATE INDEX row_open_orders_idx ON vm.row (shop_id) WHERE tbl = 'orders' AND data->>'status' NOT IN ('DELIVERED', 'CANCELLED');
CREATE INDEX row_time_idx ON vm.row (shop_id, tbl, ((data->>'at')::bigint) DESC) WHERE tbl IN ('payments', 'messages');
-- Tracking links (/track/<token>) and shop links (/s/<slug>).
CREATE UNIQUE INDEX row_public_token_idx ON vm.row ((data->>'publicToken')) WHERE tbl = 'orders';
CREATE UNIQUE INDEX row_shop_slug_idx ON vm.row ((data->>'slug')) WHERE tbl = 'shops';

-- The change log: each business has its own gap-free sequence, so a device knows when it missed something.
CREATE TABLE vm.event (
  shop_id     text        NOT NULL,
  seq         bigint      NOT NULL,
  id          text        NOT NULL,
  kind        text        NOT NULL,
  summary     text        NOT NULL,
  changes     jsonb       NOT NULL,
  -- Who may see each change, in the same order as changes ("*" anyone, "" the business only,
  -- otherwise "p:<phone>" and "o:<order id>" entries separated by "|").
  audience    jsonb       NOT NULL,
  at          bigint      NOT NULL,
  by_device   text        NOT NULL,
  mutation_id text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shop_id, seq)
);
CREATE INDEX event_created_idx ON vm.event (created_at);

-- Each business's event counter. Locking this row serialises changes to one business.
CREATE TABLE vm.shop_head (
  shop_id text   PRIMARY KEY,
  seq     bigint NOT NULL DEFAULT 0,
  -- Events below this were pruned; a device behind it reloads.
  floor   bigint NOT NULL DEFAULT 0
);

-- Every change id ever seen, with its answer, so a retry is answered and never applied twice.
CREATE TABLE vm.mutation (
  id         text        PRIMARY KEY,
  shop_id    text,
  account_id text,
  device     text        NOT NULL,
  name       text        NOT NULL,
  ok         boolean     NOT NULL,
  seq        bigint,
  error      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mutation_created_idx ON vm.mutation (created_at);

-- Daily totals for reports and Mitra (seeded history; later filled by the nightly job).
CREATE TABLE vm.day_stat (
  shop_id text  NOT NULL,
  day     text  NOT NULL,
  data    jsonb NOT NULL,
  PRIMARY KEY (shop_id, day)
);

-- People who sign in. Phone numbers are Indian 10-digit; one account per phone.
CREATE TABLE vm.account (
  id            text        PRIMARY KEY,
  phone         text        UNIQUE,
  email         text        UNIQUE,
  name          text        NOT NULL DEFAULT '',
  password_hash text,
  role          text        NOT NULL CHECK (role IN ('customer', 'owner', 'staff', 'admin')),
  shop_id       text,
  totp_secret   text,
  disabled_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (phone IS NOT NULL OR email IS NOT NULL)
);
CREATE INDEX account_shop_idx ON vm.account (shop_id) WHERE shop_id IS NOT NULL;

-- Signed-in devices. Only a hash of the token is stored.
CREATE TABLE vm.session (
  token_hash  text        PRIMARY KEY,
  account_id  text        NOT NULL REFERENCES vm.account (id) ON DELETE CASCADE,
  device      text        NOT NULL,
  kind        text        NOT NULL CHECK (kind IN ('web', 'app')),
  two_step_ok boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX session_account_idx ON vm.session (account_id);

-- One-time codes. Only a hash of the code is stored; codes expire and allow 5 tries.
CREATE TABLE vm.otp (
  id         text        PRIMARY KEY,
  phone      text        NOT NULL,
  purpose    text        NOT NULL,
  code_hash  text        NOT NULL,
  attempts   int         NOT NULL DEFAULT 0,
  used_at    timestamptz,
  expires_at timestamptz NOT NULL,
  ip         text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_phone_idx ON vm.otp (phone, created_at DESC);
CREATE INDEX otp_ip_idx ON vm.otp (ip, created_at DESC);

-- Work to do after a change is saved (WhatsApp, SMS, email, image processing). Claimed with SKIP LOCKED.
CREATE TABLE vm.job (
  id         bigserial   PRIMARY KEY,
  kind       text        NOT NULL,
  shop_id    text,
  payload    jsonb       NOT NULL,
  dedupe     text        UNIQUE,
  status     text        NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'dead')),
  attempts   int         NOT NULL DEFAULT 0,
  run_after  timestamptz NOT NULL DEFAULT now(),
  locked_at  timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at    timestamptz
);
CREATE INDEX job_ready_idx ON vm.job (run_after) WHERE status = 'queued';
CREATE INDEX job_stuck_idx ON vm.job (locked_at) WHERE status = 'running';

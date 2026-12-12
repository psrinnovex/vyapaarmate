-- What the team sees in System health: problems people hit (from the apps and the server),
-- request metrics per minute, and the live connections each server instance holds.

-- One row per distinct problem; the same crash from a thousand phones is one issue with a count.
CREATE TABLE IF NOT EXISTS vm.issue (
  fingerprint  text        PRIMARY KEY,
  source       text        NOT NULL CHECK (source IN ('web', 'app', 'server', 'job')),
  area         text        NOT NULL DEFAULT '',
  kind         text        NOT NULL DEFAULT 'error',
  message      text        NOT NULL,
  detail       text        NOT NULL DEFAULT '',
  place        text        NOT NULL DEFAULT '',
  status       text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'muted')),
  hits         bigint      NOT NULL DEFAULT 0,
  first_seen   timestamptz NOT NULL DEFAULT now(),
  last_seen    timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz,
  last_version text,
  last_agent   text
);
CREATE INDEX IF NOT EXISTS issue_recent_idx ON vm.issue (last_seen DESC);

-- Who hit it, when, on what (kept 30 days): which shops and people are affected.
CREATE TABLE IF NOT EXISTS vm.issue_hit (
  id          bigserial   PRIMARY KEY,
  fingerprint text        NOT NULL REFERENCES vm.issue (fingerprint) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  account_id  text,
  shop_id     text,
  device      text,
  version     text,
  agent       text,
  place       text,
  note        text,
  hits        int         NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS issue_hit_issue_idx ON vm.issue_hit (fingerprint, at DESC);
CREATE INDEX IF NOT EXISTS issue_hit_shop_idx ON vm.issue_hit (shop_id, at DESC) WHERE shop_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS issue_hit_at_idx ON vm.issue_hit (at);

-- Requests, errors and time per minute and name (kept 14 days). Instances add to the same row.
CREATE TABLE IF NOT EXISTS vm.metric (
  bucket   timestamptz NOT NULL,
  name     text        NOT NULL,
  count    bigint      NOT NULL DEFAULT 0,
  errors   bigint      NOT NULL DEFAULT 0,
  total_ms bigint      NOT NULL DEFAULT 0,
  max_ms   integer     NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, name)
);
CREATE INDEX IF NOT EXISTS metric_name_idx ON vm.metric (name, bucket DESC);

-- Each running server instance and the live streams (open apps) it holds, refreshed twice a minute.
CREATE TABLE IF NOT EXISTS vm.instance (
  id      text        PRIMARY KEY,
  streams integer     NOT NULL DEFAULT 0,
  seen_at timestamptz NOT NULL DEFAULT now()
);

-- Payment callbacks still waiting to be handled, for System health.
CREATE INDEX IF NOT EXISTS webhook_unhandled_idx ON vm.webhook (received_at) WHERE handled_at IS NULL;
-- Jobs that gave up, newest first, for System health.
CREATE INDEX IF NOT EXISTS job_dead_idx ON vm.job (created_at DESC) WHERE status = 'dead';

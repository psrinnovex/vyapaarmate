-- Phones that receive push notifications (Expo push tokens), and payment provider callbacks.

CREATE TABLE vm.push_token (
  token      text        PRIMARY KEY,
  account_id text        NOT NULL REFERENCES vm.account (id) ON DELETE CASCADE,
  platform   text        NOT NULL CHECK (platform IN ('ios', 'android')),
  app        text        NOT NULL CHECK (app IN ('customer', 'business')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_token_account_idx ON vm.push_token (account_id);

-- Every callback is stored as received (after its signature checks out) and handled once by a job.
CREATE TABLE vm.webhook (
  id          bigserial   PRIMARY KEY,
  provider    text        NOT NULL,
  event_id    text        NOT NULL,
  kind        text        NOT NULL,
  payload     jsonb       NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  handled_at  timestamptz,
  UNIQUE (provider, event_id)
);

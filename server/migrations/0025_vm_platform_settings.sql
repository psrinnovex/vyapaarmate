-- What an Admin sets for the whole platform in the team console (Settings): company details, plan
-- prices, the oldest app versions, the notice in the apps, our own payment keys (sealed with
-- VM_SECRETS_KEY, server/secrets.ts) and where shops pay us directly. One row per part; a part that
-- is not here falls back to the environment variables. Every change is also in vm.audit.
CREATE TABLE vm.platform_setting (
  key        text        PRIMARY KEY CHECK (key IN ('company', 'prices', 'apps', 'notice', 'gateway', 'payee')),
  value      jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text        NOT NULL
);
ALTER TABLE vm.platform_setting ENABLE ROW LEVEL SECURITY;

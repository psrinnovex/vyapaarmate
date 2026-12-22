-- Before launch: VyapaarMate is closed to the public until an Admin opens it (team console, Settings,
-- Launch). Only the landing pages, legal pages and pre-registration are open; the team and the people
-- it invited use everything (server/launch.ts). A new database starts closed.
ALTER TABLE vm.platform_setting DROP CONSTRAINT platform_setting_key_check;
ALTER TABLE vm.platform_setting ADD CONSTRAINT platform_setting_key_check CHECK (key IN ('company', 'prices', 'apps', 'notice', 'gateway', 'payee', 'launch'));
INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ('launch', '{"open": false, "day": null, "guests": []}', 'VyapaarMate') ON CONFLICT (key) DO NOTHING;

-- Shops and customers who asked to be told when VyapaarMate opens (/pre-register). One row per number
-- and kind: sending the form again corrects it. Removed after a year at most, when the person asks,
-- and with their account.
CREATE TABLE vm.preregistration (
  id           text        PRIMARY KEY,
  kind         text        NOT NULL CHECK (kind IN ('shop', 'customer')),
  name         text        NOT NULL,
  phone        text        NOT NULL,
  email        text,
  shop_name    text,
  shop_kind    text,
  town         text        NOT NULL,
  pin          text        NOT NULL,
  lang         text        NOT NULL DEFAULT 'en',
  source       text,
  contacted_at timestamptz,
  contacted_by text,
  -- When they agreed to be contacted, which the form can't be sent without.
  agreed_at    timestamptz NOT NULL DEFAULT now(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, phone)
);
CREATE INDEX preregistration_newest ON vm.preregistration (created_at DESC);
ALTER TABLE vm.preregistration ENABLE ROW LEVEL SECURITY;

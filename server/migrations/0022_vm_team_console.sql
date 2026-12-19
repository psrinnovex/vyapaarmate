-- The VyapaarMate team console. Each teammate's languages, shown on Team, and the audit log: every
-- action someone on the team takes (changes through sync, payments recorded, teammates invited or
-- removed), their sign-ins and their exports. Entries are never changed; the retention job removes
-- them after a year. account_id has no foreign key so entries outlive a removed teammate.
ALTER TABLE vm.account ADD COLUMN languages text;

CREATE TABLE vm.audit (
  id         bigserial   PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  account_id text,
  who        text        NOT NULL,
  kind       text        NOT NULL,
  did        text        NOT NULL,
  on_what    text        NOT NULL DEFAULT '',
  shop_id    text,
  ip         text
);
CREATE INDEX audit_at_idx ON vm.audit (at DESC);
ALTER TABLE vm.audit ENABLE ROW LEVEL SECURITY;

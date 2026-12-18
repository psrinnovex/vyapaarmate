-- An owner can run more than one business. vm.account.shop_id stays the business an account opens by
-- default (staff work for that one business only); vm.owner_shop lists every business an owner
-- registered, each approved or not by the team on its own. A signed-in device works on one business
-- at a time: vm.session.shop_id holds the one chosen there, and is used only while the account owns it.
CREATE TABLE vm.owner_shop (
  account_id text        NOT NULL REFERENCES vm.account (id) ON DELETE CASCADE,
  shop_id    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, shop_id)
);
CREATE INDEX owner_shop_shop_idx ON vm.owner_shop (shop_id);
ALTER TABLE vm.owner_shop ENABLE ROW LEVEL SECURITY;

INSERT INTO vm.owner_shop (account_id, shop_id, created_at)
SELECT id, shop_id, created_at FROM vm.account WHERE role = 'owner' AND shop_id IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE vm.session ADD COLUMN shop_id text;

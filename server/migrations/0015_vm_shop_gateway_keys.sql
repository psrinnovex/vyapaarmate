-- Each shop's own Cashfree keys (App ID and a sealed secret key). VyapaarMate keeps no gateway
-- account for shops: customers pay the shop's account, and refunds go back through it too.
ALTER TABLE vm.gateway_account ADD COLUMN IF NOT EXISTS app_id text;
ALTER TABLE vm.gateway_account ADD COLUMN IF NOT EXISTS secret_sealed text;
ALTER TABLE vm.gateway_account ADD COLUMN IF NOT EXISTS mode text CHECK (mode IN ('sandbox', 'production'));
ALTER TABLE vm.gateway_account ADD COLUMN IF NOT EXISTS checked_at timestamptz;

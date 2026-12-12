-- Reads that grow with the number of shops and customers stay index-backed.

-- The customer app's directory: every approved shop.
CREATE INDEX IF NOT EXISTS row_shop_status_idx ON vm.row ((data->>'status')) WHERE tbl = 'shops';

-- A business's customers, most recent first (the snapshot loads the newest few thousand).
CREATE INDEX IF NOT EXISTS row_customers_recent_idx ON vm.row (shop_id, ((data->>'lastAt')::bigint) DESC) WHERE tbl = 'customers';

-- A business's customer by phone (orders and counter bills find their regulars by number).
CREATE INDEX IF NOT EXISTS row_customer_phone_idx ON vm.row (shop_id, (data->>'phone')) WHERE tbl = 'customers';

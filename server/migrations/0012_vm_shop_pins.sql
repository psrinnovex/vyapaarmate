-- Customers discover only the businesses whose reach (up to 15 km) covers where they are
-- (features/geo.ts, docs/reach.md): an index on approved shops' pins for the box search.
CREATE INDEX IF NOT EXISTS row_shop_pin ON vm.row (((data->'geo'->>'lat')::float8), ((data->'geo'->>'lng')::float8))
  WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' AND jsonb_typeof(data->'geo') = 'object';

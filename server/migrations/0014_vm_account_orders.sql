-- Orders and reports of someone signed in with an email code are found by their account (they have no checked phone yet).
CREATE INDEX IF NOT EXISTS row_account_idx ON vm.row (tbl, (data->>'account')) WHERE tbl IN ('orders', 'tickets');

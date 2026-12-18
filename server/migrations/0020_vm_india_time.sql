-- The database reads and shows times in India's time (Asia/Kolkata, UTC+05:30), so what the SQL editor
-- and every query show matches the apps. Stored times are instants (timestamptz) and do not change;
-- the server's own day and month sums already name Asia/Kolkata, so their answers stay the same.
-- New connections pick this up; the database default is set where the role may, otherwise the role's.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'Asia/Kolkata');
EXCEPTION WHEN insufficient_privilege THEN
  EXECUTE format('ALTER ROLE %I SET timezone TO %L', current_user, 'Asia/Kolkata');
END $$;

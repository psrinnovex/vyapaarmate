-- The vm schema belongs to VyapaarMate's own server, which connects as the tables' owner, and an
-- owner is not bound by row level security. Supabase's API roles (anon, authenticated) get nothing:
-- every table has row level security on with no policies, and those roles hold no rights here, so
-- the tables stay closed even if the schema were ever added to Supabase's API. Tables added later
-- turn it on too (server/migrations.test.ts checks).
DO $$
DECLARE
  t record;
  r record;
BEGIN
  FOR t IN
    SELECT c.oid::regclass AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname IN ('vm', 'vm_migrations') AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t.name);
  END LOOP;
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA vm FROM %I', r.rolname);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA vm FROM %I', r.rolname);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA vm FROM %I', r.rolname);
    EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA vm FROM %I', r.rolname);
  END LOOP;
END
$$;

-- The job trigger names nothing outside pg_catalog, so it needs no search path (Supabase advisor).
ALTER FUNCTION vm.job_added() SET search_path = '';

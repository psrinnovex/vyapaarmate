-- Wake self-hosted workers as soon as jobs are added (they also poll every 10 seconds).
CREATE FUNCTION vm.job_added() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('vm_job', '');
  RETURN NULL;
END;
$$;
CREATE TRIGGER job_added AFTER INSERT ON vm.job FOR EACH STATEMENT EXECUTE FUNCTION vm.job_added();

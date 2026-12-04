DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT,INSERT,UPDATE ON integration_jobs TO %I', runtime_role);
  END LOOP;
END $$;

ALTER TABLE fiscal_nfce_emissions
  ADD COLUMN tp_emis smallint NOT NULL DEFAULT 1 CHECK (tp_emis IN (1, 9)),
  ADD COLUMN contingency_at timestamptz,
  ADD COLUMN contingency_reason text,
  ADD COLUMN cancel_protocol text,
  ADD COLUMN cancel_xml text,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  ADD COLUMN last_error text;

CREATE TABLE fiscal_nfce_inutilizations (
  id uuid PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  series integer NOT NULL CHECK (series BETWEEN 1 AND 999),
  start_number integer NOT NULL CHECK (start_number >= 1),
  end_number integer NOT NULL CHECK (end_number >= start_number),
  protocol text,
  cstat text,
  xmotivo text,
  signed_xml text NOT NULL,
  response_xml text,
  reason text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER no_nfce_inut_delete
  BEFORE DELETE ON fiscal_nfce_inutilizations
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON fiscal_nfce_inutilizations TO %I', runtime_role);
  END LOOP;
END $$;

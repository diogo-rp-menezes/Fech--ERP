CREATE TABLE fiscal_issuer_config (
  site_id integer PRIMARY KEY REFERENCES site,
  legal_name text NOT NULL,
  trade_name text NOT NULL,
  ie text NOT NULL CHECK (ie ~ '^[0-9]{9,14}$'),
  crt smallint NOT NULL CHECK (crt IN (1, 2, 3, 4)),
  street text NOT NULL,
  street_number text NOT NULL,
  neighborhood text NOT NULL,
  city_code text NOT NULL CHECK (city_code ~ '^53\d{5}$'),
  city_name text NOT NULL,
  uf text NOT NULL DEFAULT 'DF' CHECK (uf = 'DF'),
  cep text NOT NULL CHECK (cep ~ '^\d{8}$'),
  environment text NOT NULL DEFAULT 'homologacao' CHECK (environment IN ('homologacao', 'producao')),
  csc_id text NOT NULL CHECK (csc_id ~ '^\d{1,6}$'),
  series integer NOT NULL DEFAULT 1 CHECK (series BETWEEN 1 AND 999),
  next_number integer NOT NULL DEFAULT 1 CHECK (next_number >= 1),
  cert_subject text,
  cert_serial text,
  cert_valid_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fiscal_nfce_emissions (
  id uuid PRIMARY KEY,
  sale_id uuid NOT NULL UNIQUE REFERENCES sales,
  environment text NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  series integer NOT NULL CHECK (series BETWEEN 1 AND 999),
  number integer NOT NULL CHECK (number >= 1),
  access_key text NOT NULL UNIQUE CHECK (access_key ~ '^[0-9A-Z]{44}$'),
  status text NOT NULL CHECK (status IN ('pending', 'authorized', 'rejected', 'cancelled', 'contingency')),
  protocol text,
  cstat text,
  xmotivo text,
  signed_xml text NOT NULL,
  authorized_xml text,
  qr_url text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (environment, series, number)
);

CREATE INDEX fiscal_nfce_emissions_status
  ON fiscal_nfce_emissions(environment, status, created_at DESC);

ALTER TABLE integration_jobs
  DROP CONSTRAINT IF EXISTS integration_jobs_environment_check;
ALTER TABLE integration_jobs
  ADD CONSTRAINT integration_jobs_environment_check
  CHECK (environment IN ('simulation', 'homologacao', 'producao'));

CREATE TRIGGER no_nfce_emission_delete
  BEFORE DELETE ON fiscal_nfce_emissions
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON fiscal_issuer_config, fiscal_nfce_emissions TO %I', runtime_role);
  END LOOP;
END $$;

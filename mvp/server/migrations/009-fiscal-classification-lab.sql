CREATE TABLE fiscal_ncm_snapshots (
  sha256 text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  reference_date date NOT NULL,
  legal_act text NOT NULL,
  entries jsonb NOT NULL CHECK (jsonb_typeof(entries) = 'array'),
  imported_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fiscal_classification_trials (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products,
  product_version integer NOT NULL CHECK (product_version > 0),
  actor_id uuid NOT NULL REFERENCES users,
  reference_date date NOT NULL,
  snapshot jsonb NOT NULL,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (actor_id, fingerprint)
);
CREATE INDEX fiscal_classification_trials_product
  ON fiscal_classification_trials(product_id, created_at DESC, id);

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT ON fiscal_ncm_snapshots, fiscal_classification_trials TO %I', runtime_role);
    EXECUTE format('GRANT INSERT ON fiscal_classification_trials TO %I', runtime_role);
  END LOOP;
END $$;

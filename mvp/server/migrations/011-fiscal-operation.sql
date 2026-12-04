CREATE TABLE fiscal_product_profiles (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products,
  revision integer NOT NULL CHECK (revision > 0),
  status text NOT NULL CHECK (status IN ('draft','approved')),
  effective_from date NOT NULL,
  product_identity jsonb NOT NULL,
  data jsonb NOT NULL,
  ncm_sha256 text REFERENCES fiscal_ncm_snapshots,
  actor_id uuid NOT NULL REFERENCES users,
  review_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id,revision),
  CHECK ((status='approved') = (ncm_sha256 IS NOT NULL AND review_reference IS NOT NULL))
);
CREATE INDEX fiscal_product_profile_effective ON fiscal_product_profiles
  (product_id,effective_from DESC,revision DESC) WHERE status='approved';

CREATE TABLE fiscal_purchases (
  id uuid PRIMARY KEY,
  access_key text NOT NULL UNIQUE,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  issuer_cnpj text NOT NULL,
  recipient_cnpj text NOT NULL,
  supplier_name text NOT NULL,
  issued_date date NOT NULL,
  protocol text NOT NULL,
  xml text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fiscal_purchase_lines (
  purchase_id uuid NOT NULL REFERENCES fiscal_purchases,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 990),
  evidence jsonb NOT NULL,
  PRIMARY KEY (purchase_id,line_number)
);
CREATE TABLE fiscal_purchase_line_reviews (
  purchase_id uuid NOT NULL,
  line_number integer NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  product_id uuid REFERENCES products,
  product_name text,
  profile_id uuid REFERENCES fiscal_product_profiles,
  differences jsonb NOT NULL,
  reason text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (purchase_id,line_number,revision),
  FOREIGN KEY (purchase_id,line_number) REFERENCES fiscal_purchase_lines
);

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT ON fiscal_product_profiles, fiscal_purchases, fiscal_purchase_lines, fiscal_purchase_line_reviews TO %I', runtime_role);
    EXECUTE format('GRANT INSERT ON fiscal_ncm_snapshots TO %I', runtime_role);
  END LOOP;
END $$;

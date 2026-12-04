CREATE TABLE fiscal_supplier_item_reviews (
  id uuid PRIMARY KEY,
  trial_id uuid NOT NULL UNIQUE REFERENCES fiscal_classification_trials,
  product_id uuid NOT NULL REFERENCES products,
  supplier_cnpj text NOT NULL CHECK (supplier_cnpj ~ '^[0-9]{14}$'),
  supplier_code text NOT NULL CHECK (char_length(supplier_code) BETWEEN 1 AND 60),
  gtin text NOT NULL CHECK (gtin ~ '^([0-9]{8}|[0-9]{12,14})$'),
  valid_from date NOT NULL,
  valid_until date NOT NULL CHECK (valid_until >= valid_from),
  recorded_by uuid NOT NULL REFERENCES users,
  review_reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CHECK (ended_at IS NULL OR ended_at >= created_at)
);

CREATE UNIQUE INDEX fiscal_supplier_item_open_review ON fiscal_supplier_item_reviews
  (product_id, supplier_cnpj, supplier_code, gtin) WHERE ended_at IS NULL;

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT ON fiscal_supplier_item_reviews TO %I', runtime_role);
    EXECUTE format('GRANT UPDATE (ended_at) ON fiscal_supplier_item_reviews TO %I', runtime_role);
  END LOOP;
END $$;

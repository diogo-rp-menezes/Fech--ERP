-- Múltiplos códigos de barras (EAN/GTIN/interno) por produto para PDV, busca e NF-e

CREATE TABLE product_barcodes (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  barcode text NOT NULL CHECK (barcode ~ '^[A-Za-z0-9._-]{3,64}$'),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 60),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX product_barcodes_barcode_uidx
  ON product_barcodes (lower(barcode));

CREATE INDEX product_barcodes_product_idx
  ON product_barcodes (product_id, created_at);

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON product_barcodes TO %I', runtime_role);
  END LOOP;
END $$;

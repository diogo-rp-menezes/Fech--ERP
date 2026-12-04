CREATE TABLE fiscal_purchase_receipts (
  id uuid PRIMARY KEY,
  purchase_id uuid NOT NULL,
  line_number integer NOT NULL,
  review_revision integer NOT NULL,
  product_id uuid NOT NULL REFERENCES products,
  commercial_quantity numeric(18,4) NOT NULL CHECK (commercial_quantity > 0),
  conversion_factor numeric(18,6) NOT NULL CHECK (conversion_factor > 0),
  stock_quantity_milli bigint NOT NULL CHECK (stock_quantity_milli > 0),
  unit_cost_cents bigint CHECK (unit_cost_cents >= 0),
  stock_movement_id uuid NOT NULL UNIQUE REFERENCES stock_movements,
  reason text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  command_id uuid NOT NULL UNIQUE REFERENCES commands DEFERRABLE INITIALLY DEFERRED,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (purchase_id, line_number) REFERENCES fiscal_purchase_lines,
  FOREIGN KEY (purchase_id, line_number, review_revision) REFERENCES fiscal_purchase_line_reviews
);

CREATE INDEX fiscal_purchase_receipts_line
  ON fiscal_purchase_receipts(purchase_id, line_number, received_at, id);

CREATE TRIGGER no_purchase_receipt_change
  BEFORE UPDATE OR DELETE ON fiscal_purchase_receipts
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT ON fiscal_purchase_receipts TO %I', runtime_role);
  END LOOP;
END $$;

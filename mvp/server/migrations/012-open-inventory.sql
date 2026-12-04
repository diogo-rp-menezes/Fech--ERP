ALTER TABLE stock_movements
  ADD COLUMN ledger_number bigint,
  ADD COLUMN recorded_at timestamptz,
  ADD COLUMN unit text,
  ADD COLUMN command_id uuid REFERENCES commands DEFERRABLE INITIALLY DEFERRED,
  ADD COLUMN actor_id uuid REFERENCES users;
-- O tempo dos registros antigos conserva a evidência disponível.
ALTER TABLE stock_movements DISABLE TRIGGER immutable_stock;
UPDATE stock_movements m SET recorded_at=m.created_at,unit=p.unit FROM products p WHERE p.id=m.product_id;
WITH ordered AS (
  SELECT id,row_number() OVER (ORDER BY created_at,id) AS number FROM stock_movements
) UPDATE stock_movements m SET ledger_number=o.number FROM ordered o WHERE o.id=m.id;
ALTER TABLE stock_movements ENABLE TRIGGER immutable_stock;
CREATE SEQUENCE stock_movements_ledger_number_seq OWNED BY stock_movements.ledger_number;
SELECT setval('stock_movements_ledger_number_seq',COALESCE(MAX(ledger_number),0)+1,false) FROM stock_movements;
ALTER TABLE stock_movements ALTER COLUMN ledger_number SET DEFAULT nextval('stock_movements_ledger_number_seq');
ALTER TABLE stock_movements ALTER COLUMN ledger_number SET NOT NULL;
ALTER TABLE stock_movements ADD CONSTRAINT stock_ledger_number_unique UNIQUE(ledger_number);
ALTER TABLE stock_movements ALTER COLUMN recorded_at SET DEFAULT clock_timestamp();
ALTER TABLE stock_movements ALTER COLUMN recorded_at SET NOT NULL;
CREATE INDEX stock_ledger_product ON stock_movements(product_id,ledger_number);

CREATE TABLE inventory_counts (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products,
  actor_id uuid NOT NULL REFERENCES users,
  unit text NOT NULL,
  baseline_milli bigint NOT NULL CHECK(baseline_milli>=0),
  baseline_ledger bigint NOT NULL,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  counted_at timestamptz,
  received_at timestamptz,
  quantity_milli bigint CHECK(quantity_milli>=0),
  delta_milli bigint,
  balance_after_milli bigint CHECK(balance_after_milli>=0),
  status text NOT NULL DEFAULT 'counting' CHECK(status IN ('counting','recorded','applied','cancelled')),
  version integer NOT NULL DEFAULT 1,
  applied_at timestamptz,
  reason text,
  movement_id uuid UNIQUE REFERENCES stock_movements
);
CREATE UNIQUE INDEX one_active_inventory ON inventory_counts(product_id)
  WHERE status IN ('counting','recorded');
CREATE FUNCTION protect_inventory_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IN ('applied','cancelled') THEN RAISE EXCEPTION 'Contagem encerrada é imutável'; END IF;
  IF (to_jsonb(NEW)-ARRAY['counted_at','received_at','quantity_milli','delta_milli','balance_after_milli','status','version','applied_at','reason','movement_id'])
     IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['counted_at','received_at','quantity_milli','delta_milli','balance_after_milli','status','version','applied_at','reason','movement_id'])
     THEN RAISE EXCEPTION 'Referência da contagem é imutável'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER immutable_inventory BEFORE UPDATE ON inventory_counts FOR EACH ROW EXECUTE FUNCTION protect_inventory_count();
CREATE TRIGGER no_inventory_delete BEFORE DELETE ON inventory_counts FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT,INSERT,UPDATE ON inventory_counts TO %I',runtime_role);
    EXECUTE format('GRANT USAGE,SELECT ON SEQUENCE stock_movements_ledger_number_seq TO %I',runtime_role);
  END LOOP;
END $$;

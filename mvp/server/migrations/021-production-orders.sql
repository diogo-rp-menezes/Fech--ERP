-- Módulo de Produção em Lote (Ordens de Produção): baixa de insumos, entrada de produto acabado,
-- custo médio, rastreabilidade de lote/validade e suporte fiscal (Bloco K / H) e contábil.

-- Permite produtos "preparado" com controle de estoque próprio (produção em lote)
ALTER TABLE products
  DROP CONSTRAINT IF EXISTS product_kind_rules,
  ADD CONSTRAINT product_kind_rules CHECK (
    (kind='revenda') OR
    (kind='insumo' AND stock_control AND route='nenhum') OR
    (kind='preparado' AND unit='UN' AND route<>'nenhum') OR
    (kind='servico' AND NOT stock_control AND unit='UN' AND route='nenhum')
  );

CREATE TABLE production_orders (
  id uuid PRIMARY KEY,
  order_number bigserial NOT NULL UNIQUE,
  product_id uuid NOT NULL REFERENCES products(id),
  product_name text NOT NULL,
  product_unit text NOT NULL CHECK (product_unit IN ('UN', 'KG', 'L')),
  product_ncm text NOT NULL DEFAULT '',
  production_date date NOT NULL,
  quantity_milli bigint NOT NULL CHECK (quantity_milli > 0),
  batch_code text NOT NULL DEFAULT '',
  expires_at date,
  total_cost_cents bigint NOT NULL CHECK (total_cost_cents >= 0),
  unit_cost_cents bigint NOT NULL CHECK (unit_cost_cents >= 0),
  notes text NOT NULL DEFAULT '',
  stock_movement_id uuid NOT NULL UNIQUE REFERENCES stock_movements(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  command_id uuid NOT NULL UNIQUE REFERENCES commands(id) DEFERRABLE INITIALLY DEFERRED,
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz,
  reversal_reason text,
  reversed_by uuid REFERENCES users(id),
  reversal_stock_movement_id uuid UNIQUE REFERENCES stock_movements(id),
  CHECK ((reversed_at IS NULL) = (reversed_by IS NULL))
);

CREATE INDEX production_orders_date_idx ON production_orders (production_date DESC, order_number DESC);
CREATE INDEX production_orders_product_idx ON production_orders (product_id, production_date DESC);

CREATE FUNCTION protect_production_order_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_stock_movement_id')
     IS DISTINCT FROM
     (to_jsonb(OLD) - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_stock_movement_id')
  THEN
    RAISE EXCEPTION 'Ordem de produção registrada é imutável';
  END IF;
  IF OLD.reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Estorno de ordem de produção já registrado é imutável';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER no_production_order_delete
  BEFORE DELETE ON production_orders
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

CREATE TRIGGER protect_production_order_update
  BEFORE UPDATE ON production_orders
  FOR EACH ROW EXECUTE FUNCTION protect_production_order_record();

CREATE TABLE production_consumptions (
  id uuid PRIMARY KEY,
  production_order_id uuid NOT NULL REFERENCES production_orders(id),
  component_id uuid NOT NULL REFERENCES products(id),
  component_name text NOT NULL,
  component_unit text NOT NULL CHECK (component_unit IN ('UN', 'KG', 'L')),
  component_ncm text NOT NULL DEFAULT '',
  planned_quantity_milli bigint NOT NULL CHECK (planned_quantity_milli > 0),
  actual_quantity_milli bigint NOT NULL CHECK (actual_quantity_milli > 0),
  unit_cost_cents bigint NOT NULL CHECK (unit_cost_cents >= 0),
  total_cost_cents bigint NOT NULL CHECK (total_cost_cents >= 0),
  stock_movement_id uuid NOT NULL UNIQUE REFERENCES stock_movements(id),
  reversal_stock_movement_id uuid UNIQUE REFERENCES stock_movements(id)
);

CREATE INDEX production_consumptions_order_idx ON production_consumptions (production_order_id);
CREATE INDEX production_consumptions_component_idx ON production_consumptions (component_id);

CREATE FUNCTION protect_production_consumption_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'reversal_stock_movement_id')
     IS DISTINCT FROM
     (to_jsonb(OLD) - 'reversal_stock_movement_id')
  THEN
    RAISE EXCEPTION 'Consumo de produção registrado é imutável';
  END IF;
  IF OLD.reversal_stock_movement_id IS NOT NULL THEN
    RAISE EXCEPTION 'Estorno de consumo de produção já registrado é imutável';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER no_production_consumption_delete
  BEFORE DELETE ON production_consumptions
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

CREATE TRIGGER protect_production_consumption_update
  BEFORE UPDATE ON production_consumptions
  FOR EACH ROW EXECUTE FUNCTION protect_production_consumption_record();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT ON production_orders, production_consumptions TO %I', runtime_role);
    EXECUTE format('GRANT UPDATE (reversed_at, reversal_reason, reversed_by, reversal_stock_movement_id) ON production_orders TO %I', runtime_role);
    EXECUTE format('GRANT UPDATE (reversal_stock_movement_id) ON production_consumptions TO %I', runtime_role);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE production_orders_order_number_seq TO %I', runtime_role);
  END LOOP;
END $$;

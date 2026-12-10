-- Ciclo de vida em 2 etapas para Ordem de Produção: em_producao -> concluida (ou cancelada / estornada)

ALTER TABLE production_orders
  ADD COLUMN status text NOT NULL DEFAULT 'concluida'
    CHECK (status IN ('em_producao', 'concluida', 'cancelada', 'estornada')),
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN completed_by uuid REFERENCES users(id),
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancel_reason text NOT NULL DEFAULT '',
  ADD COLUMN cancelled_by uuid REFERENCES users(id);

ALTER TABLE production_orders
  ALTER COLUMN stock_movement_id DROP NOT NULL;

ALTER TABLE production_orders
  DROP CONSTRAINT IF EXISTS production_orders_quantity_milli_check,
  ADD CONSTRAINT production_orders_quantity_milli_check CHECK (quantity_milli >= 0);

ALTER TABLE production_orders
  DROP CONSTRAINT IF EXISTS production_orders_qty_balance,
  ADD CONSTRAINT production_orders_qty_balance CHECK (
    status IN ('em_producao', 'cancelada')
    OR (quantity_milli > 0 AND planned_quantity_milli = quantity_milli + loss_quantity_milli)
  );

ALTER TABLE production_orders DISABLE TRIGGER protect_production_order_update;

UPDATE production_orders
   SET status = CASE WHEN reversed_at IS NOT NULL THEN 'estornada' ELSE 'concluida' END,
       completed_at = created_at,
       completed_by = actor_id
 WHERE completed_at IS NULL;

ALTER TABLE production_orders ENABLE TRIGGER protect_production_order_update;

CREATE OR REPLACE FUNCTION protect_production_order_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'em_producao' THEN
    IF NEW.status NOT IN ('concluida', 'cancelada') THEN
      RAISE EXCEPTION 'Transição inválida de status na ordem de produção';
    END IF;
    IF (NEW.id, NEW.order_number, NEW.product_id, NEW.product_name, NEW.product_unit, NEW.production_date, NEW.planned_quantity_milli, NEW.actor_id, NEW.command_id, NEW.created_at)
       IS DISTINCT FROM
       (OLD.id, OLD.order_number, OLD.product_id, OLD.product_name, OLD.product_unit, OLD.production_date, OLD.planned_quantity_milli, OLD.actor_id, OLD.command_id, OLD.created_at)
    THEN
      RAISE EXCEPTION 'Dados originais da ordem de produção são imutáveis';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'concluida' THEN
    IF NEW.status <> 'estornada' THEN
      RAISE EXCEPTION 'Ordem de produção concluída só pode ser estornada';
    END IF;
    IF (to_jsonb(NEW) - 'status' - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_stock_movement_id')
       IS DISTINCT FROM
       (to_jsonb(OLD) - 'status' - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_stock_movement_id')
    THEN
      RAISE EXCEPTION 'Dados da ordem de produção concluída são imutáveis';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Ordem de produção encerrada (cancelada/estornada) é imutável';
END;
$$;

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.production_orders', 'INSERT')
  LOOP
    EXECUTE format('GRANT UPDATE ON production_orders TO %I', runtime_role);
  END LOOP;
END $$;

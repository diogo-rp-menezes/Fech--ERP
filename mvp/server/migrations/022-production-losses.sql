-- Controle de perdas / refugo na Ordem de Produção (CPC 16 + Bloco K + Partida 3.2.02 Perdas na Produção)

ALTER TABLE production_orders
  ADD COLUMN planned_quantity_milli bigint NOT NULL DEFAULT 0,
  ADD COLUMN loss_quantity_milli bigint NOT NULL DEFAULT 0 CHECK (loss_quantity_milli >= 0),
  ADD COLUMN good_cost_cents bigint NOT NULL DEFAULT 0 CHECK (good_cost_cents >= 0),
  ADD COLUMN loss_cost_cents bigint NOT NULL DEFAULT 0 CHECK (loss_cost_cents >= 0),
  ADD COLUMN loss_reason text NOT NULL DEFAULT '';

ALTER TABLE production_orders DISABLE TRIGGER protect_production_order_update;

UPDATE production_orders
   SET planned_quantity_milli = quantity_milli,
       good_cost_cents = total_cost_cents,
       loss_quantity_milli = 0,
       loss_cost_cents = 0
 WHERE planned_quantity_milli = 0;

ALTER TABLE production_orders ENABLE TRIGGER protect_production_order_update;

ALTER TABLE production_orders
  ADD CONSTRAINT production_orders_qty_balance
    CHECK (planned_quantity_milli = quantity_milli + loss_quantity_milli),
  ADD CONSTRAINT production_orders_cost_balance
    CHECK (good_cost_cents + loss_cost_cents = total_cost_cents);

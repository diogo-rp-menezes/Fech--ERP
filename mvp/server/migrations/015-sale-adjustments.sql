CREATE TABLE sale_adjustments (
  id uuid PRIMARY KEY,
  sale_id uuid NOT NULL UNIQUE REFERENCES sales,
  original_shift_id uuid NOT NULL REFERENCES shifts,
  adjustment_shift_id uuid NOT NULL REFERENCES shifts,
  business_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('estorno_pos_fechamento', 'estorno_com_fiado_recebido')),
  cash_refund_cents bigint NOT NULL CHECK (cash_refund_cents >= 0),
  credit_cancelled_cents bigint NOT NULL CHECK (credit_cancelled_cents >= 0),
  credit_refunded_cents bigint NOT NULL CHECK (credit_refunded_cents >= 0),
  credit_refund_method text CHECK (credit_refund_method IN ('dinheiro', 'externo')),
  external_refund_reference text,
  return_stock boolean NOT NULL,
  reason text NOT NULL,
  actor_id uuid NOT NULL REFERENCES users,
  command_id uuid NOT NULL UNIQUE REFERENCES commands DEFERRABLE INITIALLY DEFERRED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sale_adjustments_date ON sale_adjustments(business_date, adjustment_shift_id);

CREATE TRIGGER no_sale_adjustment_change
  BEFORE UPDATE OR DELETE ON sale_adjustments
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT ON sale_adjustments TO %I', runtime_role);
  END LOOP;
END $$;

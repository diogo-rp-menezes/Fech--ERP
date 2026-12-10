-- Módulo de Contas a Pagar: fornecedores, títulos e histórico auditável de baixas/estornos

CREATE TABLE suppliers (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  trade_name text NOT NULL DEFAULT '',
  cnpj text UNIQUE CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]{14}$'),
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  default_term_days integer NOT NULL DEFAULT 30 CHECK (default_term_days BETWEEN 0 AND 365),
  notes text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX suppliers_name_idx ON suppliers (lower(name));

CREATE TABLE payables (
  id uuid PRIMARY KEY,
  supplier_id uuid REFERENCES suppliers(id),
  supplier_name text NOT NULL CHECK (char_length(btrim(supplier_name)) BETWEEN 1 AND 120),
  supplier_cnpj text CHECK (supplier_cnpj IS NULL OR supplier_cnpj ~ '^[0-9]{14}$'),
  purchase_id uuid REFERENCES fiscal_purchases(id),
  document_number text NOT NULL DEFAULT '',
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  category text NOT NULL CHECK (
    category IN (
      'fornecedores',
      'insumos',
      'aluguel',
      'energia_agua',
      'folha_equipe',
      'impostos',
      'manutencao',
      'servicos',
      'marketing',
      'outros'
    )
  ),
  installment_number integer NOT NULL DEFAULT 1 CHECK (installment_number >= 1),
  installment_total integer NOT NULL DEFAULT 1 CHECK (installment_total >= installment_number),
  issue_date date NOT NULL,
  due_date date NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  paid_cents bigint NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= amount_cents),
  status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'parcial', 'pago', 'cancelado')),
  notes text NOT NULL DEFAULT '',
  cancelled_at timestamptz,
  cancel_reason text,
  actor_id uuid NOT NULL REFERENCES users(id),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'cancelado') = (cancelled_at IS NOT NULL)),
  CHECK (status <> 'cancelado' OR paid_cents = 0)
);

CREATE INDEX payables_due_status_idx ON payables (due_date, status);
CREATE INDEX payables_supplier_idx ON payables (supplier_id);
CREATE INDEX payables_purchase_idx ON payables (purchase_id) WHERE purchase_id IS NOT NULL;
CREATE INDEX payables_category_idx ON payables (category, due_date);

CREATE FUNCTION protect_payable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelado' THEN
    RAISE EXCEPTION 'Título cancelado é imutável';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER no_payable_delete
  BEFORE DELETE ON payables
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

CREATE TRIGGER protect_payable_update
  BEFORE UPDATE ON payables
  FOR EACH ROW EXECUTE FUNCTION protect_payable_record();

CREATE TABLE payable_payments (
  id uuid PRIMARY KEY,
  payable_id uuid NOT NULL REFERENCES payables(id),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  method text NOT NULL CHECK (
    method IN ('dinheiro', 'pix', 'transferencia', 'boleto', 'cartao', 'outros')
  ),
  paid_date date NOT NULL,
  reference text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  shift_id uuid REFERENCES shifts(id),
  cash_movement_id uuid UNIQUE REFERENCES cash_movements(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  command_id uuid NOT NULL REFERENCES commands(id) DEFERRABLE INITIALLY DEFERRED,
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz,
  reversal_reason text,
  reversed_by uuid REFERENCES users(id),
  reversal_shift_id uuid REFERENCES shifts(id),
  reversal_cash_movement_id uuid UNIQUE REFERENCES cash_movements(id),
  CHECK ((reversed_at IS NOT NULL) = (reversed_by IS NOT NULL))
);

CREATE INDEX payable_payments_payable_idx ON payable_payments (payable_id, created_at DESC);
CREATE INDEX payable_payments_date_idx ON payable_payments (paid_date);

CREATE FUNCTION protect_payable_payment_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_shift_id' - 'reversal_cash_movement_id')
     IS DISTINCT FROM
     (to_jsonb(OLD) - 'reversed_at' - 'reversal_reason' - 'reversed_by' - 'reversal_shift_id' - 'reversal_cash_movement_id')
  THEN
    RAISE EXCEPTION 'Pagamento registrado é imutável';
  END IF;
  IF OLD.reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Estorno de pagamento já registrado é imutável';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER no_payable_payment_delete
  BEFORE DELETE ON payable_payments
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

CREATE TRIGGER protect_payable_payment_update
  BEFORE UPDATE ON payable_payments
  FOR EACH ROW EXECUTE FUNCTION protect_payable_payment_snapshot();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON suppliers, payables, payable_payments TO %I', runtime_role);
  END LOOP;
END $$;

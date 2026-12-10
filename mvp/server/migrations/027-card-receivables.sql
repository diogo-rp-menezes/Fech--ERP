-- Fase 3: Recebíveis de Cartão (parcelas, taxas MDR, liquidação em conta bancária e antecipação)

CREATE TABLE card_receivables (
  id uuid PRIMARY KEY,
  sale_id uuid NOT NULL REFERENCES sales(id),
  payment_index integer NOT NULL DEFAULT 0,
  payment_method_id uuid REFERENCES payment_methods(id),
  payment_method_name text NOT NULL DEFAULT '',
  destination_account_id uuid REFERENCES financial_accounts(id),
  acquirer text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT '',
  installment_number integer NOT NULL DEFAULT 1 CHECK (installment_number >= 1),
  installment_total integer NOT NULL DEFAULT 1 CHECK (installment_total >= installment_number),
  sale_date date NOT NULL,
  expected_settlement_date date NOT NULL,
  gross_cents bigint NOT NULL CHECK (gross_cents > 0),
  fee_bps integer NOT NULL DEFAULT 0 CHECK (fee_bps >= 0),
  fee_cents bigint NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
  net_cents bigint NOT NULL CHECK (net_cents >= 0),
  nsu_reference text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'liquidado', 'antecipado', 'estornado')),
  settled_at timestamptz,
  settled_date date,
  settled_amount_cents bigint,
  anticipation_fee_cents bigint NOT NULL DEFAULT 0 CHECK (anticipation_fee_cents >= 0),
  bank_transaction_id uuid REFERENCES bank_transactions(id),
  settled_by uuid REFERENCES users(id),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX card_receivables_status_date_idx
  ON card_receivables (status, expected_settlement_date ASC);

CREATE INDEX card_receivables_sale_idx
  ON card_receivables (sale_id);

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON card_receivables TO %I', runtime_role);
  END LOOP;
END $$;

-- Fase 4: Conciliação Bancária (Importação OFX/CSV, deduplicação por FITID e pareamento automático)

CREATE TABLE bank_statements (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES financial_accounts(id),
  format text NOT NULL CHECK (format IN ('ofx', 'csv')),
  filename text NOT NULL CHECK (char_length(trim(filename)) BETWEEN 1 AND 200),
  sha256 text NOT NULL,
  period_start date,
  period_end date,
  bank_balance_cents bigint,
  total_lines integer NOT NULL DEFAULT 0,
  imported_lines integer NOT NULL DEFAULT 0,
  skipped_duplicates integer NOT NULL DEFAULT 0,
  actor_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bank_statements_account_idx
  ON bank_statements (account_id, created_at DESC);

CREATE TABLE bank_statement_lines (
  id uuid PRIMARY KEY,
  statement_id uuid NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES financial_accounts(id),
  fitid text NOT NULL CHECK (char_length(trim(fitid)) BETWEEN 1 AND 128),
  posted_date date NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents <> 0),
  memo text NOT NULL,
  trn_type text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'conciliado', 'ignorado')),
  matched_transaction_id uuid REFERENCES bank_transactions(id),
  reconciled_at timestamptz,
  reconciled_by uuid REFERENCES users(id),
  ignore_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX bank_statement_lines_account_fitid_uidx
  ON bank_statement_lines (account_id, fitid);

CREATE INDEX bank_statement_lines_account_status_idx
  ON bank_statement_lines (account_id, status, posted_date DESC);

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON bank_statements, bank_statement_lines TO %I', runtime_role);
  END LOOP;
END $$;

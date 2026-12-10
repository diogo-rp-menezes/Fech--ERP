-- Fase 1 (Tesouraria): Contas Financeiras (Bancos & Cofre) + Razão Bancário Imutável + Vínculo com Contas a Pagar

CREATE TABLE financial_accounts (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  type text NOT NULL CHECK (type IN ('conta_corrente', 'poupanca', 'cofre', 'carteira_digital')),
  bank_code text NOT NULL DEFAULT '' CHECK (char_length(bank_code) <= 10),
  agency text NOT NULL DEFAULT '' CHECK (char_length(agency) <= 20),
  account_number text NOT NULL DEFAULT '' CHECK (char_length(account_number) <= 30),
  pix_key text NOT NULL DEFAULT '' CHECK (char_length(pix_key) <= 120),
  opening_balance_cents bigint NOT NULL DEFAULT 0,
  opening_balance_date date NOT NULL DEFAULT CURRENT_DATE,
  current_balance_cents bigint NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX financial_accounts_name_uidx
  ON financial_accounts (lower(trim(name)));

CREATE TABLE bank_transactions (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES financial_accounts(id),
  ledger_number bigserial NOT NULL UNIQUE,
  transaction_date date NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents <> 0),
  balance_after_cents bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN (
    'saldo_inicial',
    'venda_pix',
    'liquidacao_cartao',
    'pagamento_fornecedor',
    'estorno_pagamento',
    'transferencia_entrada',
    'transferencia_saida',
    'deposito_caixa',
    'tarifa_bancaria',
    'ajuste_manual'
  )),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 2 AND 240),
  reference text NOT NULL DEFAULT '' CHECK (char_length(reference) <= 120),
  payable_payment_id uuid REFERENCES payable_payments(id),
  shift_id uuid REFERENCES shifts(id),
  transfer_pair_id uuid,
  reconciled_at timestamptz,
  actor_id uuid REFERENCES users(id),
  command_id uuid REFERENCES commands(id) DEFERRABLE INITIALLY DEFERRED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bank_transactions_account_date_idx
  ON bank_transactions (account_id, transaction_date DESC, ledger_number DESC);

CREATE OR REPLACE FUNCTION protect_bank_transaction_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Histórico bancário imutável: registre um lançamento de estorno';
  END IF;
  IF (to_jsonb(NEW) - 'reconciled_at') IS DISTINCT FROM (to_jsonb(OLD) - 'reconciled_at') THEN
    RAISE EXCEPTION 'Histórico bancário imutável: apenas conciliação pode ser atualizada';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER immutable_bank_transactions
  BEFORE UPDATE OR DELETE ON bank_transactions
  FOR EACH ROW EXECUTE FUNCTION protect_bank_transaction_record();

ALTER TABLE payable_payments
  ADD COLUMN financial_account_id uuid REFERENCES financial_accounts(id),
  ADD COLUMN bank_transaction_id uuid REFERENCES bank_transactions(id);

INSERT INTO financial_accounts (
  id, name, type, bank_code, opening_balance_cents, current_balance_cents, is_default, notes
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'Cofre da Loja',
  'cofre',
  '',
  0,
  0,
  true,
  'Conta padrão para dinheiro recolhido do caixa e despesas pagas fora da gaveta.'
) ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON financial_accounts, bank_transactions TO %I', runtime_role);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE bank_transactions_ledger_number_seq TO %I', runtime_role);
  END LOOP;
END $$;

-- Fase 2: Formas de Pagamento Configuráveis, Bandeiras, Adquirentes, Taxas MDR e NFC-e (tPag/tBand)

CREATE TABLE payment_methods (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  base_method text NOT NULL CHECK (base_method IN ('dinheiro', 'cartao', 'pix', 'fiado')),
  payment_type text NOT NULL CHECK (payment_type IN (
    'dinheiro', 'pix', 'debito', 'credito', 'vale_alimentacao', 'vale_refeicao', 'fiado', 'outros'
  )),
  sefaz_tpag text NOT NULL CHECK (sefaz_tpag IN ('01', '03', '04', '05', '10', '11', '17', '20', '99')),
  acquirer text NOT NULL DEFAULT '' CHECK (char_length(acquirer) <= 60),
  acquirer_cnpj text NOT NULL DEFAULT '' CHECK (acquirer_cnpj = '' OR acquirer_cnpj ~ '^[0-9A-Z]{14}$'),
  destination_account_id uuid REFERENCES financial_accounts(id),
  integration_mode text NOT NULL DEFAULT 'pos' CHECK (integration_mode IN ('nenhum', 'pos', 'tef')),
  requires_reference boolean NOT NULL DEFAULT false,
  allows_installments boolean NOT NULL DEFAULT false,
  max_installments integer NOT NULL DEFAULT 1 CHECK (max_installments BETWEEN 1 AND 24),
  default_fee_bps integer NOT NULL DEFAULT 0 CHECK (default_fee_bps BETWEEN 0 AND 5000),
  default_fixed_fee_cents integer NOT NULL DEFAULT 0 CHECK (default_fixed_fee_cents BETWEEN 0 AND 100000),
  default_settlement_days integer NOT NULL DEFAULT 0 CHECK (default_settlement_days BETWEEN 0 AND 365),
  sort_order integer NOT NULL DEFAULT 100,
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX payment_methods_name_uidx
  ON payment_methods (lower(trim(name)));

CREATE TABLE payment_method_rates (
  id uuid PRIMARY KEY,
  payment_method_id uuid NOT NULL REFERENCES payment_methods(id) ON DELETE CASCADE,
  brand text NOT NULL CHECK (brand IN (
    'visa', 'mastercard', 'elo', 'amex', 'hipercard', 'alelo', 'sodexo', 'ticket', 'vr', 'cabal', 'outros'
  )),
  sefaz_tband text NOT NULL CHECK (sefaz_tband IN ('01', '02', '03', '04', '05', '06', '07', '08', '09', '99')),
  min_installments integer NOT NULL DEFAULT 1 CHECK (min_installments BETWEEN 1 AND 24),
  max_installments integer NOT NULL DEFAULT 1 CHECK (max_installments BETWEEN 1 AND 24 AND max_installments >= min_installments),
  fee_bps integer NOT NULL DEFAULT 0 CHECK (fee_bps BETWEEN 0 AND 5000),
  fixed_fee_cents integer NOT NULL DEFAULT 0 CHECK (fixed_fee_cents BETWEEN 0 AND 100000),
  settlement_days integer NOT NULL DEFAULT 1 CHECK (settlement_days BETWEEN 0 AND 365),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_method_rates_method_idx
  ON payment_method_rates (payment_method_id, brand, min_installments);

INSERT INTO payment_methods (
  id, name, base_method, payment_type, sefaz_tpag, integration_mode,
  requires_reference, allows_installments, max_installments,
  default_fee_bps, default_fixed_fee_cents, default_settlement_days, sort_order
) VALUES
  ('00000000-0000-4000-8100-000000000001', 'Dinheiro', 'dinheiro', 'dinheiro', '01', 'nenhum', false, false, 1, 0, 0, 0, 10),
  ('00000000-0000-4000-8100-000000000002', 'PIX', 'pix', 'pix', '17', 'pos', true, false, 1, 0, 0, 0, 20),
  ('00000000-0000-4000-8100-000000000003', 'Cartão de Débito', 'cartao', 'debito', '04', 'pos', true, false, 1, 149, 0, 1, 30),
  ('00000000-0000-4000-8100-000000000004', 'Cartão de Crédito', 'cartao', 'credito', '03', 'pos', true, true, 6, 299, 0, 30, 40),
  ('00000000-0000-4000-8100-000000000005', 'Fiado / Conta Cliente', 'fiado', 'fiado', '05', 'nenhum', false, false, 1, 0, 0, 0, 50)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.products', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON payment_methods, payment_method_rates TO %I', runtime_role);
  END LOOP;
END $$;

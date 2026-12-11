-- TEF PayGo Windows (Troca de Arquivos / Simulador / Extensível para PGWebLib)
-- Persistência não-volátil obrigatória para confirmação (CNF), desfazimento (NCN)
-- pós-queda de energia, múltiplos cartões e evidências de homologação.

CREATE TABLE IF NOT EXISTS tef_configs (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  provider TEXT NOT NULL DEFAULT 'disabled' CHECK (provider IN ('disabled', 'paygo_file', 'mock')),
  environment TEXT NOT NULL DEFAULT 'homologacao' CHECK (environment IN ('homologacao', 'producao')),
  req_dir TEXT NOT NULL DEFAULT 'C:\PAYGO\Req',
  resp_dir TEXT NOT NULL DEFAULT 'C:\PAYGO\Resp',
  timeout_ms INTEGER NOT NULL DEFAULT 120000 CHECK (timeout_ms BETWEEN 5000 AND 300000),
  auto_confirm BOOLEAN NOT NULL DEFAULT true,
  print_two_copies BOOLEAN NOT NULL DEFAULT true,
  automation_name TEXT NOT NULL DEFAULT 'Fecho ERP',
  automation_version TEXT NOT NULL DEFAULT '0.1.0',
  pdc_code TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO tef_configs (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE SEQUENCE IF NOT EXISTS tef_req_id_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS tef_transactions (
  id UUID PRIMARY KEY,
  req_id BIGINT NOT NULL DEFAULT nextval('tef_req_id_seq'),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  sale_id UUID REFERENCES sales(id) ON DELETE SET NULL,
  shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
  payment_method_id UUID REFERENCES payment_methods(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('paygo_file', 'mock')),
  operation TEXT NOT NULL CHECK (operation IN ('CRT', 'CNC', 'ADM')),
  status TEXT NOT NULL CHECK (status IN (
    'initiated',
    'authorized_pending_confirm',
    'confirmed',
    'undone_ncn',
    'cancelled_cnc',
    'denied',
    'error'
  )),
  amount_cents BIGINT NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  payment_type TEXT,
  installments INTEGER NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 24),
  financing_type TEXT NOT NULL DEFAULT 'avista' CHECK (financing_type IN ('avista', 'lojista', 'administradora')),
  brand_raw TEXT NOT NULL DEFAULT '',
  card_brand TEXT,
  sefaz_tband TEXT,
  acquirer_name TEXT NOT NULL DEFAULT '',
  acquirer_cnpj TEXT NOT NULL DEFAULT '',
  auth_code TEXT NOT NULL DEFAULT '',
  nsu_host TEXT NOT NULL DEFAULT '',
  nsu_local TEXT NOT NULL DEFAULT '',
  finalization_key TEXT NOT NULL DEFAULT '',
  tx_timestamp TEXT NOT NULL DEFAULT '',
  receipt_merchant TEXT NOT NULL DEFAULT '',
  receipt_customer TEXT NOT NULL DEFAULT '',
  receipt_reduced TEXT NOT NULL DEFAULT '',
  status_message TEXT NOT NULL DEFAULT '',
  raw_request JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_response JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tef_transactions_status
  ON tef_transactions(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tef_transactions_sale
  ON tef_transactions(sale_id) WHERE sale_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tef_transactions_order
  ON tef_transactions(order_id) WHERE order_id IS NOT NULL;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON tef_configs, tef_transactions TO %I', r.rolname);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE tef_req_id_seq TO %I', r.rolname);
  END LOOP;
END $$;

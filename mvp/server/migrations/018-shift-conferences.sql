-- Conferência auditável (append-only) de caixas fechados
-- Preserva 100% imutável o fechamento original do operador em `shifts`
-- e registra cada revisão/ajuste do conferente em `shift_conferences`.

CREATE TABLE IF NOT EXISTS shift_conferences (
  id uuid PRIMARY KEY,
  shift_id uuid NOT NULL REFERENCES shifts(id),
  revision int NOT NULL CHECK (revision >= 1),
  reviewer_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('conferido', 'conferido_com_ajuste', 'divergencia_pendente')),
  cash_counted_cents bigint NOT NULL CHECK (cash_counted_cents >= 0),
  retained_cents bigint NOT NULL CHECK (retained_cents >= 0),
  remitted_cents bigint NOT NULL CHECK (remitted_cents >= 0),
  card_cents bigint NOT NULL CHECK (card_cents >= 0),
  pix_cents bigint NOT NULL CHECK (pix_cents >= 0),
  credit_cents bigint NOT NULL CHECK (credit_cents >= 0),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shift_id, revision)
);

CREATE INDEX IF NOT EXISTS shift_conferences_shift_idx
  ON shift_conferences (shift_id, revision DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fecho_app') THEN
    GRANT SELECT, INSERT ON shift_conferences TO fecho_app;
  END IF;
END $$;

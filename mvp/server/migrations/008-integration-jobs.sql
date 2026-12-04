CREATE TABLE integration_jobs (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('pix', 'nfce')),
  environment text NOT NULL CHECK (environment = 'simulation'),
  order_id uuid REFERENCES orders,
  sale_id uuid REFERENCES sales,
  provider text NOT NULL,
  request jsonb NOT NULL,
  status text NOT NULL DEFAULT 'prepared'
    CHECK (status IN ('prepared', 'pending', 'completed', 'rejected', 'review')),
  external_id text,
  outcome jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'pix' AND order_id IS NOT NULL AND sale_id IS NULL)
      OR (kind = 'nfce' AND sale_id IS NOT NULL AND order_id IS NULL))
);

CREATE UNIQUE INDEX integration_pix_open ON integration_jobs(order_id)
  WHERE kind = 'pix' AND status <> 'rejected';
CREATE UNIQUE INDEX integration_nfce_sale ON integration_jobs(sale_id)
  WHERE kind = 'nfce';
CREATE UNIQUE INDEX integration_external_identity
  ON integration_jobs(kind, environment, provider, external_id)
  WHERE external_id IS NOT NULL;

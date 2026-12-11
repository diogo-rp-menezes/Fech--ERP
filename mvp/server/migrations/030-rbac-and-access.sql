-- Gestão de Papéis e Permissões (RBAC) personalizável

CREATE TABLE rbac_roles (
  name text PRIMARY KEY CHECK (char_length(trim(name)) BETWEEN 2 AND 40),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 200),
  is_system boolean NOT NULL DEFAULT false,
  is_admin boolean NOT NULL DEFAULT false,
  permissions text[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO rbac_roles (name, description, is_system, is_admin, permissions) VALUES
  ('Gerente', 'Administrador completo com acesso irrestrito a todos os módulos.', true, true, ARRAY[
    'salao.view','order.manage','order.cancel',
    'cozinha.view','ticket.advance','production.manage',
    'caixa.view','shift.operate','sale.pay','sale.reverse','conference.view',
    'payables.view','payables.manage','credit.manage','banking.view','banking.manage',
    'catalog.manage','inventory.manage','entries.manage','payment_methods.manage','fiscal.manage',
    'reports.view','team.manage'
  ]),
  ('Caixa', 'Operação de frente de loja, abertura/fechamento de caixa, vendas e recebimentos.', true, false, ARRAY[
    'salao.view','order.manage','cozinha.view',
    'caixa.view','shift.operate','sale.pay','conference.view',
    'payables.view','payables.manage','credit.manage','banking.view','reports.view'
  ]),
  ('Garçom', 'Atendimento de mesas, abertura de comandas e envio de pedidos.', true, false, ARRAY[
    'salao.view','order.manage','cozinha.view','ticket.advance'
  ]),
  ('Cozinha', 'Fila KDS de preparo e gestão de Ordens de Produção.', true, false, ARRAY[
    'cozinha.view','ticket.advance','production.manage'
  ]),
  ('Contador', 'Consulta fiscal, relatórios gerenciais/contábeis, NF-e e conferências.', true, false, ARRAY[
    'production.manage','caixa.view','conference.view',
    'payables.view','credit.manage','banking.view',
    'entries.manage','payment_methods.manage','fiscal.manage','reports.view'
  ])
ON CONFLICT (name) DO NOTHING;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_fkey
  FOREIGN KEY (role) REFERENCES rbac_roles(name) ON UPDATE CASCADE;

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.users', 'INSERT')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON rbac_roles TO %I', runtime_role);
  END LOOP;
END $$;

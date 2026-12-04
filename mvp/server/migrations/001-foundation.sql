CREATE TABLE schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE site (id integer PRIMARY KEY CHECK(id=1), name text NOT NULL, issuer_cnpj text);
INSERT INTO site(id,name) VALUES(1,'Loja em implantação');
CREATE TABLE users (
 id uuid PRIMARY KEY, username text NOT NULL UNIQUE, name text NOT NULL, role text NOT NULL CHECK(role IN ('Gerente','Caixa','Garçom','Cozinha','Contador')),
 password_hash text NOT NULL, pin_hash text NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE TABLE terminals (id uuid PRIMARY KEY, name text NOT NULL, token_hash text UNIQUE NOT NULL, active boolean NOT NULL DEFAULT true);
CREATE TABLE sessions (token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users, terminal_id uuid REFERENCES terminals, expires_at timestamptz NOT NULL);
CREATE TABLE login_attempts (username text PRIMARY KEY, failures integer NOT NULL, locked_until timestamptz);
CREATE TABLE products (
 id uuid PRIMARY KEY, external_id text UNIQUE, name text NOT NULL, price_cents bigint NOT NULL CHECK(price_cents>=0), cost_cents bigint NOT NULL CHECK(cost_cents>=0),
 quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK(quantity>=0), unit text NOT NULL CHECK(unit IN ('UN','KG','L')),
 stock_control boolean NOT NULL DEFAULT true, active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE TABLE recipe_components (product_id uuid NOT NULL REFERENCES products, component_id uuid NOT NULL REFERENCES products, quantity numeric(18,3) NOT NULL CHECK(quantity>0), PRIMARY KEY(product_id,component_id), CHECK(product_id<>component_id));
CREATE TABLE customers (id uuid PRIMARY KEY, name text NOT NULL, credit_limit_cents bigint NOT NULL CHECK(credit_limit_cents>=0), debt_cents bigint NOT NULL DEFAULT 0 CHECK(debt_cents>=0), version integer NOT NULL DEFAULT 1);
CREATE TABLE shifts (
 id uuid PRIMARY KEY, operator_id uuid NOT NULL REFERENCES users, opened_at timestamptz NOT NULL DEFAULT now(), business_date date NOT NULL,
 opening_cents bigint NOT NULL CHECK(opening_cents>=0), closed_at timestamptz, counted_cents bigint, expected_cents bigint, difference_cents bigint, reason text, handover text,
 version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX one_open_shift ON shifts ((true)) WHERE closed_at IS NULL;
CREATE TABLE orders (
 id uuid PRIMARY KEY, table_number integer NOT NULL CHECK(table_number BETWEEN 1 AND 999), status text NOT NULL DEFAULT 'aberta' CHECK(status IN ('aberta','paga','cancelada')),
 items jsonb NOT NULL DEFAULT '[]', discount_cents bigint NOT NULL DEFAULT 0 CHECK(discount_cents>=0), service boolean NOT NULL DEFAULT false,
 customer_id uuid REFERENCES customers, opened_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX one_open_table ON orders(table_number) WHERE status='aberta';
CREATE TABLE tickets (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders, table_number integer NOT NULL, items jsonb NOT NULL,
 status text NOT NULL DEFAULT 'fila' CHECK(status IN ('fila','preparo','pronto','entregue','cancelado')), version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sales (
 id uuid PRIMARY KEY, order_id uuid UNIQUE NOT NULL REFERENCES orders, shift_id uuid NOT NULL REFERENCES shifts, customer_id uuid REFERENCES customers,
 business_date date NOT NULL, snapshot jsonb NOT NULL, payments jsonb NOT NULL, total_cents bigint NOT NULL CHECK(total_cents>=0), cash_cents bigint NOT NULL CHECK(cash_cents>=0),
 change_cents bigint NOT NULL CHECK(change_cents>=0), credit_cents bigint NOT NULL DEFAULT 0 CHECK(credit_cents>=0), credit_remaining_cents bigint NOT NULL DEFAULT 0 CHECK(credit_remaining_cents>=0), reversed_at timestamptz, reversal_reason text, external_refund_reference text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cash_movements (id uuid PRIMARY KEY, shift_id uuid NOT NULL REFERENCES shifts, sale_id uuid REFERENCES sales, amount_cents bigint NOT NULL, kind text NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE stock_movements (id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES products, order_id uuid REFERENCES orders, quantity numeric(18,3) NOT NULL, kind text NOT NULL, reason text NOT NULL, cost_cents bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE credit_receipts (id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES customers, shift_id uuid NOT NULL REFERENCES shifts, amount_cents bigint NOT NULL CHECK(amount_cents>0), method text NOT NULL, reference text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE credit_allocations (receipt_id uuid NOT NULL REFERENCES credit_receipts, sale_id uuid NOT NULL REFERENCES sales, amount_cents bigint NOT NULL CHECK(amount_cents>0), PRIMARY KEY(receipt_id,sale_id));
CREATE TABLE fiscal_documents (id uuid PRIMARY KEY, sale_id uuid NOT NULL UNIQUE REFERENCES sales, access_key text NOT NULL UNIQUE, total_cents bigint NOT NULL, basis text NOT NULL DEFAULT 'conta' CHECK(basis IN ('conta','sem_servico')), protocol text NOT NULL, xml text NOT NULL, status text NOT NULL DEFAULT 'informado_pelo_xml', reviewed_at timestamptz, reason text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit (id bigserial PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users, command_id uuid NOT NULL, action text NOT NULL, entity_id uuid, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE commands (id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users, fingerprint text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE events (id bigserial PRIMARY KEY, command_id uuid NOT NULL UNIQUE REFERENCES commands, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX orders_opened ON orders(opened_at);
CREATE INDEX sales_business_date ON sales(business_date,shift_id);
CREATE INDEX tickets_pending ON tickets(status,created_at);
CREATE INDEX audit_time ON audit(created_at);
CREATE INDEX stock_product ON stock_movements(product_id,created_at);
CREATE FUNCTION prevent_history_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Histórico imutável: registre um evento de correção'; END; $$;
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON audit FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
CREATE TRIGGER immutable_cash BEFORE UPDATE OR DELETE ON cash_movements FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
CREATE TRIGGER immutable_stock BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
CREATE TRIGGER immutable_credit_receipts BEFORE UPDATE OR DELETE ON credit_receipts FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
CREATE TRIGGER immutable_credit_allocations BEFORE UPDATE OR DELETE ON credit_allocations FOR EACH ROW EXECUTE FUNCTION prevent_history_change();
CREATE FUNCTION protect_sale_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF (to_jsonb(NEW)-'reversed_at'-'reversal_reason'-'external_refund_reference'-'credit_remaining_cents') IS DISTINCT FROM (to_jsonb(OLD)-'reversed_at'-'reversal_reason'-'external_refund_reference'-'credit_remaining_cents') THEN RAISE EXCEPTION 'Snapshot da venda é imutável'; END IF;
 IF OLD.reversed_at IS NOT NULL THEN RAISE EXCEPTION 'Estorno já registrado é imutável'; END IF;
 RETURN NEW; END; $$;
CREATE TRIGGER immutable_sale_snapshot BEFORE UPDATE ON sales FOR EACH ROW EXECUTE FUNCTION protect_sale_snapshot();
CREATE FUNCTION protect_closed_shift() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF OLD.closed_at IS NOT NULL THEN RAISE EXCEPTION 'Fechamento confirmado é imutável'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER immutable_closed_shift BEFORE UPDATE ON shifts FOR EACH ROW EXECUTE FUNCTION protect_closed_shift();

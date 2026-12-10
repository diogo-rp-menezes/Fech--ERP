-- Cancelamento / estorno auditável de NF-e de entrada, liberando a chave para reimportação
-- Também atualiza a constraint de CNPJ em suppliers/payables para suportar CNPJ alfanumérico (2026)

ALTER TABLE suppliers
  DROP CONSTRAINT IF EXISTS suppliers_cnpj_check,
  ADD CONSTRAINT suppliers_cnpj_check
    CHECK (cnpj IS NULL OR cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$');

ALTER TABLE payables
  DROP CONSTRAINT IF EXISTS payables_supplier_cnpj_check,
  ADD CONSTRAINT payables_supplier_cnpj_check
    CHECK (supplier_cnpj IS NULL OR supplier_cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$');

ALTER TABLE fiscal_purchases
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancel_reason text,
  ADD COLUMN cancelled_by uuid REFERENCES users(id);

ALTER TABLE fiscal_purchases
  ADD CONSTRAINT fiscal_purchases_cancel_consistency
  CHECK ((cancelled_at IS NULL) = (cancelled_by IS NULL));

ALTER TABLE fiscal_purchases
  DROP CONSTRAINT IF EXISTS fiscal_purchases_access_key_key;

CREATE UNIQUE INDEX fiscal_purchases_active_access_key
  ON fiscal_purchases (access_key)
  WHERE cancelled_at IS NULL;

CREATE FUNCTION protect_fiscal_purchase_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'cancelled_at' - 'cancel_reason' - 'cancelled_by')
     IS DISTINCT FROM
     (to_jsonb(OLD) - 'cancelled_at' - 'cancel_reason' - 'cancelled_by')
  THEN
    RAISE EXCEPTION 'Dados originais da NF-e de entrada são imutáveis';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cancelamento de NF-e já registrado é imutável';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER no_fiscal_purchase_delete
  BEFORE DELETE ON fiscal_purchases
  FOR EACH ROW EXECUTE FUNCTION prevent_history_change();

CREATE TRIGGER protect_fiscal_purchase_update
  BEFORE UPDATE ON fiscal_purchases
  FOR EACH ROW EXECUTE FUNCTION protect_fiscal_purchase_record();

DO $$
DECLARE runtime_role text;
BEGIN
  FOR runtime_role IN SELECT rolname FROM pg_roles
    WHERE rolname ~ '^fecho_app(_[a-f0-9]{32})?$'
      AND has_table_privilege(rolname, 'public.fiscal_purchases', 'INSERT')
  LOOP
    EXECUTE format(
      'GRANT UPDATE (cancelled_at, cancel_reason, cancelled_by) ON fiscal_purchases TO %I',
      runtime_role
    );
  END LOOP;
END $$;

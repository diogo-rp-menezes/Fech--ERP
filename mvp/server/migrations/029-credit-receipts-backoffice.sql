-- Permite recebimento de fiado pela Retaguarda (sem exigir turno de caixa aberto) com vínculo direto a conta bancária/cofre

ALTER TABLE credit_receipts
  ALTER COLUMN shift_id DROP NOT NULL,
  ADD COLUMN business_date date,
  ADD COLUMN financial_account_id uuid REFERENCES financial_accounts(id),
  ADD COLUMN bank_transaction_id uuid REFERENCES bank_transactions(id);

ALTER TABLE credit_receipts DISABLE TRIGGER immutable_credit_receipts;

UPDATE credit_receipts r
   SET business_date = COALESCE(
     (SELECT s.business_date FROM shifts s WHERE s.id = r.shift_id),
     (r.created_at AT TIME ZONE 'America/Sao_Paulo')::date
   )
 WHERE r.business_date IS NULL;

ALTER TABLE credit_receipts ENABLE TRIGGER immutable_credit_receipts;

ALTER TABLE credit_receipts
  ALTER COLUMN business_date SET DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  ALTER COLUMN business_date SET NOT NULL;

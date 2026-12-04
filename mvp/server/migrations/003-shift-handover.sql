ALTER TABLE shifts
  ADD COLUMN retained_cents bigint CHECK(retained_cents>=0),
  ADD COLUMN remitted_cents bigint CHECK(remitted_cents>=0),
  ADD COLUMN previous_shift_id uuid UNIQUE REFERENCES shifts(id),
  ADD COLUMN expected_opening_cents bigint CHECK(expected_opening_cents>=0),
  ADD COLUMN opening_difference_cents bigint,
  ADD COLUMN opening_reason text;
ALTER TABLE shifts ADD CONSTRAINT closing_handover_balances CHECK (
  (retained_cents IS NULL AND remitted_cents IS NULL) OR
  (closed_at IS NOT NULL AND counted_cents IS NOT NULL AND retained_cents IS NOT NULL AND remitted_cents IS NOT NULL AND retained_cents+remitted_cents=counted_cents)
);

ALTER TABLE orders ADD COLUMN guest_name text NOT NULL DEFAULT '' CHECK (char_length(guest_name) <= 120);

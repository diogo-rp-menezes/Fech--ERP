DROP INDEX one_open_table;
ALTER TABLE orders ADD COLUMN order_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE;
CREATE INDEX open_orders_by_table ON orders(table_number) WHERE status='aberta';

-- Código interno permanente. A sequência independe do nome, posição e importação.
ALTER TABLE products ADD COLUMN product_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE;

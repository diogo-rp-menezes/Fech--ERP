ALTER TABLE products ADD COLUMN kind text NOT NULL DEFAULT 'revenda' CHECK(kind IN ('revenda','preparado','insumo','servico')),
 ADD COLUMN route text NOT NULL DEFAULT 'cozinha' CHECK(route IN ('cozinha','balcao','nenhum')),
 ADD COLUMN minimum_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK(minimum_quantity>=0);
UPDATE products p SET kind='preparado' WHERE EXISTS(SELECT 1 FROM recipe_components r WHERE r.product_id=p.id);
ALTER TABLE products ADD CONSTRAINT product_kind_rules CHECK (
 (kind='revenda') OR (kind='insumo' AND stock_control AND route='nenhum') OR
 (kind='preparado' AND NOT stock_control AND unit='UN' AND route<>'nenhum') OR
 (kind='servico' AND NOT stock_control AND unit='UN' AND route='nenhum')
);
ALTER TABLE tickets ADD COLUMN station text NOT NULL DEFAULT 'cozinha' CHECK(station IN ('cozinha','balcao'));

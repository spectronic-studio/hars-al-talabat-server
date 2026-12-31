-- HARES M20: add a dedicated children's storefront template without changing existing entitlements.
ALTER TABLE template_catalog DROP CONSTRAINT IF EXISTS template_catalog_template_code_check;
ALTER TABLE template_catalog ADD CONSTRAINT template_catalog_template_code_check CHECK (template_code IN (
  'boutique-atelier','fashion-runway','beauty-studio','tech-slate',
  'artisan-pantry','heritage-luxe','electro-circuit','digital-workspace','playroom-kids'
));
INSERT INTO template_catalog(template_code,price_dzd,purchasable)
VALUES ('playroom-kids',0,false)
ON CONFLICT (template_code) DO NOTHING;

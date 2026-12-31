ALTER TABLE marketing_campaigns ADD COLUMN IF NOT EXISTS landing_title text NOT NULL DEFAULT '';
ALTER TABLE marketing_campaigns ADD COLUMN IF NOT EXISTS landing_copy text NOT NULL DEFAULT '';
ALTER TABLE marketing_campaigns ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES products(id) ON DELETE SET NULL;

-- HARES M1: ترحيل إضافي فقط (لا تعديل مدمر ولا إسقاط أعمدة أو جداول)
-- يُطبَّق بحساب مالك المخطط عبر node db/migrate.js، وقابل لإعادة التشغيل.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_ws_idem_uq ON orders (workspace_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  name text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  logo_url text,
  cover_url text,
  theme jsonb NOT NULL DEFAULT '{}'::jsonb,
  sections jsonb NOT NULL DEFAULT '{}'::jsonb,
  contact jsonb NOT NULL DEFAULT '{}'::jsonb,
  template text NOT NULL DEFAULT 'editorial-quiet',
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,78}$'),
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, slug)
);
CREATE INDEX IF NOT EXISTS categories_ws_idx ON categories (workspace_id, sort, name);

CREATE TABLE IF NOT EXISTS product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text NOT NULL DEFAULT '',
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images (product_id, sort);

CREATE TABLE IF NOT EXISTS product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text,
  price_override numeric CHECK (price_override IS NULL OR price_override >= 0),
  stock int NOT NULL DEFAULT 0 CHECK (stock >= 0),
  options jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS variants_product_idx ON product_variants (product_id, active);
CREATE UNIQUE INDEX IF NOT EXISTS variants_ws_sku_uq ON product_variants (workspace_id, sku) WHERE sku IS NOT NULL AND sku <> '';

CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  order_id text NOT NULL,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  name_snapshot text NOT NULL,
  options_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  unit_price numeric NOT NULL CHECK (unit_price >= 0),
  qty int NOT NULL CHECK (qty > 0),
  line_total numeric NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, order_id) REFERENCES orders(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (workspace_id, order_id);

CREATE TABLE IF NOT EXISTS order_attribution (
  visitor_token text NOT NULL,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  landing_path text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  order_id text,
  PRIMARY KEY (workspace_id, visitor_token)
);
CREATE INDEX IF NOT EXISTS attribution_order_idx ON order_attribution (workspace_id, order_id) WHERE order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS inventory_moves (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  delta int NOT NULL,
  reason text NOT NULL,
  order_id text,
  actor text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inventory_moves_ws_created_idx ON inventory_moves (workspace_id, created_at DESC);

-- سجل حركات المخزون للإلحاق فقط؛ يمنع التلاحق بالسجلات أو تعديلها بعد الخصم
REVOKE UPDATE, DELETE, TRUNCATE ON inventory_moves FROM PUBLIC;

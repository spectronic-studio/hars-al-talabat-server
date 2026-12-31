-- Product categories can be shared by multiple products.
CREATE UNIQUE INDEX IF NOT EXISTS products_ws_id_uq ON products(workspace_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS categories_ws_id_uq ON categories(workspace_id, id);
CREATE TABLE IF NOT EXISTS product_categories (
  workspace_id uuid NOT NULL,
  product_id uuid NOT NULL,
  category_id uuid NOT NULL,
  PRIMARY KEY (workspace_id, product_id, category_id),
  FOREIGN KEY (workspace_id, product_id) REFERENCES products(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, category_id) REFERENCES categories(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS product_categories_category_idx
  ON product_categories(workspace_id, category_id, product_id);
CREATE TABLE IF NOT EXISTS product_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  product_id uuid NOT NULL,
  mime text NOT NULL,
  content_base64 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, product_id) REFERENCES products(workspace_id, id) ON DELETE CASCADE
);

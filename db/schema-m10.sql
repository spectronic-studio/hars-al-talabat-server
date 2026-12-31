CREATE TABLE IF NOT EXISTS store_addresses (
  slug text PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO store_addresses(slug,workspace_id)
SELECT slug,workspace_id FROM stores ON CONFLICT(slug) DO NOTHING;
CREATE INDEX IF NOT EXISTS store_addresses_workspace_idx ON store_addresses(workspace_id);
ALTER TABLE stores ADD COLUMN IF NOT EXISTS seo_title text NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN IF NOT EXISTS seo_description text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL, source text NOT NULL, medium text NOT NULL, active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(workspace_id, name)
);
CREATE TABLE IF NOT EXISTS discount_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  code text NOT NULL, kind text NOT NULL CHECK(kind IN ('percent','fixed')), value numeric(12,2) NOT NULL CHECK(value>0),
  min_subtotal numeric(12,2) NOT NULL DEFAULT 0 CHECK(min_subtotal>=0), max_uses integer CHECK(max_uses>0),
  uses integer NOT NULL DEFAULT 0 CHECK(uses>=0), active boolean NOT NULL DEFAULT true,
  starts_at timestamptz, ends_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(workspace_id,code), CHECK(kind <> 'percent' OR value<=100), CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>starts_at)
);
CREATE TABLE IF NOT EXISTS discount_redemptions (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  discount_id uuid NOT NULL REFERENCES discount_codes(id), order_id text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK(amount>=0), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,order_id)
);
CREATE INDEX IF NOT EXISTS discount_redemptions_code_idx ON discount_redemptions(workspace_id,discount_id);

ALTER TABLE plans ADD COLUMN IF NOT EXISTS product_limit integer NOT NULL DEFAULT 0 CHECK(product_limit>=0);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '{"marketing":true,"reports":true}'::jsonb;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS period_start timestamptz;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS period_end timestamptz;
CREATE TABLE IF NOT EXISTS subscription_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS subscription_request_pending_idx ON subscription_requests(workspace_id) WHERE status='pending';
CREATE TABLE IF NOT EXISTS subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id), amount_dzd integer NOT NULL CHECK(amount_dzd>0), reference text NOT NULL,
  period_start timestamptz NOT NULL, period_end timestamptz NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(workspace_id,reference)
);
INSERT INTO subscriptions(workspace_id,plan_id,status,usage_count,usage_reset_at)
SELECT w.id,p.id,'active',0,date_trunc('month',now()) FROM workspaces w CROSS JOIN plans p WHERE p.code='free'
ON CONFLICT(workspace_id) DO NOTHING;

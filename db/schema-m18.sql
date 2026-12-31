-- HARES M18: template entitlements, individually purchased themes and PDP layout options.
CREATE TABLE IF NOT EXISTS template_catalog (
  template_code text PRIMARY KEY CHECK (template_code IN (
    'boutique-atelier','fashion-runway','beauty-studio','tech-slate',
    'artisan-pantry','heritage-luxe','electro-circuit','digital-workspace'
  )),
  price_dzd integer NOT NULL DEFAULT 0 CHECK (price_dzd >= 0),
  purchasable boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT purchasable OR price_dzd > 0)
);

INSERT INTO template_catalog(template_code) VALUES
  ('boutique-atelier'),('fashion-runway'),('beauty-studio'),('tech-slate'),
  ('artisan-pantry'),('heritage-luxe'),('electro-circuit'),('digital-workspace')
ON CONFLICT (template_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS template_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  template_code text NOT NULL REFERENCES template_catalog(template_code),
  price_dzd integer NOT NULL CHECK (price_dzd >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','rejected')),
  grant_source text NOT NULL DEFAULT 'purchase' CHECK (grant_source IN ('purchase','legacy')),
  payment_reference text,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS template_purchase_open_uq
  ON template_purchases(workspace_id,template_code) WHERE status IN ('pending','active');
CREATE UNIQUE INDEX IF NOT EXISTS template_purchase_reference_uq
  ON template_purchases(payment_reference) WHERE payment_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS template_purchase_queue_idx
  ON template_purchases(status,requested_at) WHERE status='pending';
CREATE INDEX IF NOT EXISTS template_purchase_workspace_idx
  ON template_purchases(workspace_id,status,template_code);

-- Existing premium-template stores retain access after rollout.
INSERT INTO template_purchases(workspace_id,template_code,price_dzd,status,grant_source,requested_by,resolved_at)
SELECT s.workspace_id,s.template,0,'active','legacy',m.user_id,now()
  FROM stores s
  JOIN LATERAL (SELECT user_id FROM workspace_members WHERE workspace_id=s.workspace_id AND role='owner' ORDER BY created_at LIMIT 1) m ON true
 WHERE s.template IN (SELECT template_code FROM template_catalog)
ON CONFLICT DO NOTHING;

UPDATE plans SET features=COALESCE(features,'{}'::jsonb) ||
  '{"premium_templates":false,"advanced_product_pages":false}'::jsonb
 WHERE code IN ('free','starter');
UPDATE plans SET features=COALESCE(features,'{}'::jsonb) ||
  '{"premium_templates":true,"advanced_product_pages":true}'::jsonb
 WHERE code='pro';

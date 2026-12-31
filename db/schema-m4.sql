-- HARES M4: ترحيل إضافي فقط (أدوار المنصة المنفصلة، الشحن كـ adapter، حدود الباقات)
-- لا تعديل مدمر على الجداول القائمة، وقابل لإعادة التشغيل.

CREATE TABLE IF NOT EXISTS platform_roles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('platform_admin', 'confirmation_agent')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  device_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS platform_sessions_user_idx ON platform_sessions (user_id);

CREATE TABLE IF NOT EXISTS shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  order_id text NOT NULL,
  adapter text NOT NULL CHECK (adapter IN ('manual', 'simulated')),
  external_ref text NOT NULL DEFAULT '',
  tracking text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'shipment_created'
    CHECK (status IN ('shipment_created', 'shipped', 'in_transit', 'delivered', 'cancelled')),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, order_id) REFERENCES orders(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS shipments_active_order_uq
  ON shipments (workspace_id, order_id) WHERE status <> 'cancelled';

-- منع إعادة المخزون المكررة عند الإلغاء/المرتجع: حدث إلحاقي واحد لكل طلب
CREATE UNIQUE INDEX IF NOT EXISTS order_events_restock_uq
  ON order_events (workspace_id, order_id) WHERE event_type = 'inventory_restored';

-- باقات افتراضية؛ order_limit = 0 يعني بلا حد (توافق مع المساحات القائمة قبل M4)
INSERT INTO plans(code, name, price_dzd, order_limit) VALUES
  ('free', 'مجانية', 0, 0),
  ('starter', 'انطلاقة', 2500, 200),
  ('pro', 'احترافية', 7000, 1000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO subscriptions(workspace_id, plan_id, status, usage_count, usage_reset_at)
SELECT w.id, p.id, 'active', 0, date_trunc('month', now())
FROM workspaces w CROSS JOIN plans p
WHERE p.code = 'free'
  AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.workspace_id = w.id);

-- حارس الطلبات — مخطط المرحلة 1 (PostgreSQL)
-- يُطبَّق عبر node db/migrate.js داخل معاملة واحدة وقابل لإعادة التشغيل.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  phone_norm text UNIQUE,
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  device_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'متجري',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  lang text NOT NULL DEFAULT 'ar',
  rev bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','staff','readonly')),
  -- صلاحيات دقيقة يمنحها المالك للموظف: orders:write, orders:delete, settings:write, audit:read, members:manage
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
ALTER TABLE workspace_members ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS wm_user_idx ON workspace_members (user_id);

CREATE TABLE IF NOT EXISTS public_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  public_key text UNIQUE NOT NULL,
  kind text NOT NULL DEFAULT 'cod',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS public_links_ws_idx ON public_links (workspace_id);

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  phone_norm text NOT NULL,
  name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, phone_norm)
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  sku text,
  name text NOT NULL,
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active boolean NOT NULL DEFAULT true,
  raw_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS products_ws_sku_uq ON products (workspace_id, sku) WHERE sku IS NOT NULL AND sku <> '';
CREATE INDEX IF NOT EXISTS products_ws_active_idx ON products (workspace_id, active, name);

CREATE TABLE IF NOT EXISTS orders (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  customer text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  phone_norm text,
  wilaya text NOT NULL DEFAULT '',
  commune text NOT NULL DEFAULT '',
  product text NOT NULL DEFAULT '',
  qty integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  channel text NOT NULL DEFAULT '',
  carrier text NOT NULL DEFAULT '',
  ship_type text NOT NULL DEFAULT 'domicile',
  ship_fee numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'wait',
  tracking text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  source text,
  confirmed_at timestamptz,
  returned_reason text,
  confirm_token text UNIQUE NOT NULL,
  confirm_decision text,
  confirm_at timestamptz,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  raw_json jsonb,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, code)
);
CREATE INDEX IF NOT EXISTS orders_ws_created_idx ON orders (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_ws_status_idx ON orders (workspace_id, status);
CREATE INDEX IF NOT EXISTS orders_ws_phone_idx ON orders (workspace_id, phone_norm);
CREATE INDEX IF NOT EXISTS orders_confirm_token_idx ON orders (confirm_token);

CREATE TABLE IF NOT EXISTS order_events (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  order_id text NOT NULL,
  actor text NOT NULL DEFAULT 'system',
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_ws_order_idx ON order_events (workspace_id, order_id, created_at);

CREATE TABLE IF NOT EXISTS carrier_rates (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  carrier_id text NOT NULL,
  wilaya text NOT NULL,
  fee numeric NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, carrier_id, wilaya)
);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  spent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_ws_spent_idx ON expenses (workspace_id, spent_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  workspace_id uuid REFERENCES workspaces(id) ON DELETE SET NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  ip_hash char(64),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_ws_created_idx ON audit_logs (workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  price_dzd integer NOT NULL DEFAULT 0,
  order_limit integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subscriptions (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES plans(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'free',
  usage_count integer NOT NULL DEFAULT 0,
  usage_reset_at timestamptz NOT NULL DEFAULT now()
);

-- سجل العمليات للإلحاق فقط على مستوى قاعدة البيانات
REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC;

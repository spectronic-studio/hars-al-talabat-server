ALTER TABLE stores ADD COLUMN IF NOT EXISTS platform_status text NOT NULL DEFAULT 'active'
  CHECK(platform_status IN ('active','paused'));

CREATE TABLE IF NOT EXISTS store_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  submitted_slug text NOT NULL CHECK(length(submitted_slug) BETWEEN 2 AND 60),
  category text NOT NULL CHECK(category IN ('illegal_content','counterfeit','fraud','privacy','other')),
  details text NOT NULL CHECK(length(details) BETWEEN 20 AND 2000),
  ip_hash char(64) NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewing','actioned','dismissed')),
  platform_note text NOT NULL DEFAULT '' CHECK(length(platform_note)<=1000),
  merchant_response text NOT NULL DEFAULT '' CHECK(length(merchant_response)<=2000),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  merchant_responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_reports_status_created_idx ON store_reports(status,created_at DESC);
CREATE INDEX IF NOT EXISTS store_reports_workspace_created_idx ON store_reports(workspace_id,created_at DESC);

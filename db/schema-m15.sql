ALTER TABLE expenses ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES marketing_campaigns(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS expenses_ws_campaign_spent_idx ON expenses(workspace_id,campaign_id,spent_at DESC);

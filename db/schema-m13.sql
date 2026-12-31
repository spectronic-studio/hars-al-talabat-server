CREATE TABLE IF NOT EXISTS store_design_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_design_versions_workspace_created_idx
  ON store_design_versions(workspace_id, created_at DESC);

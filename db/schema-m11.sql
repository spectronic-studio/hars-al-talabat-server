-- Merchant-managed connection requests. No provider credentials are stored here.
CREATE TABLE IF NOT EXISTS merchant_connection_requests (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('domain','shipping')),
  value text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status = 'pending'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, kind)
);

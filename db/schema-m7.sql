-- Shipments can be returned after dispatch.
ALTER TABLE shipments DROP CONSTRAINT IF EXISTS shipments_status_check;
ALTER TABLE shipments ADD CONSTRAINT shipments_status_check
  CHECK (status IN ('shipment_created','shipped','in_transit','delivered','cancelled','returned'));
CREATE INDEX IF NOT EXISTS shipments_ws_updated_idx ON shipments(workspace_id, updated_at DESC);

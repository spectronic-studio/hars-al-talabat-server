-- HARES M19: dedicated platform owner and reversible template lifecycle.
ALTER TABLE platform_roles DROP CONSTRAINT IF EXISTS platform_roles_role_check;
ALTER TABLE platform_roles ADD CONSTRAINT platform_roles_role_check
  CHECK (role IN ('platform_owner','platform_admin','confirmation_agent'));
CREATE UNIQUE INDEX IF NOT EXISTS platform_single_owner_uq
  ON platform_roles(role) WHERE role='platform_owner';

ALTER TABLE template_catalog ADD COLUMN IF NOT EXISTS lifecycle_status text NOT NULL DEFAULT 'active';
ALTER TABLE template_catalog DROP CONSTRAINT IF EXISTS template_catalog_lifecycle_status_check;
ALTER TABLE template_catalog ADD CONSTRAINT template_catalog_lifecycle_status_check
  CHECK (lifecycle_status IN ('active','maintenance','retired'));

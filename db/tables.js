/* قائمة الجداول المنطقية للنسخ والاستعادة — مصدر واحد يمنع انحراف backup/restore-check */
module.exports = [
  'schema_migrations', 'users', 'sessions', 'workspaces', 'workspace_members',
  'public_links', 'customers', 'products', 'orders', 'order_events', 'carrier_rates',
  'audit_logs', 'plans', 'subscriptions',
  // إضافات M1
  'stores', 'store_reports', 'categories', 'product_images', 'product_variants',
  'order_items', 'order_attribution', 'inventory_moves',
  // إضافات M4
  'platform_roles', 'platform_sessions', 'shipments',
  // إضافات M5
  'perf_metrics',
  // كتالوج M6
  'product_categories', 'product_media',
  // تسويق M8
  'marketing_campaigns', 'discount_codes', 'discount_redemptions', 'expenses',
  'subscription_requests', 'subscription_payments', 'store_addresses', 'merchant_connection_requests', 'merchant_provider_credentials', 'store_design_versions',
  // M17 account security and shared abuse controls
  'account_security', 'rate_limit_windows',
  // M18 template pricing and per-workspace entitlements
  'template_catalog', 'template_purchases'
];

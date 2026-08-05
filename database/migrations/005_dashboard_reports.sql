-- BAR ERP SAAS - Migration 005
-- Sprint 4 : dashboard et rapports V1.

INSERT INTO permissions (permission_code, permission_name, module_name, is_system_permission) VALUES
  ('dashboard.read', 'Voir le dashboard', 'dashboard', TRUE),
  ('reports.sales.read', 'Voir le rapport ventes', 'reports', TRUE),
  ('reports.cash.read', 'Voir le rapport caisse', 'reports', TRUE),
  ('reports.stock.read', 'Voir le rapport stock', 'reports', TRUE),
  ('reports.margins.read', 'Voir le rapport marges', 'reports', TRUE)
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_name = EXCLUDED.module_name,
    is_system_permission = EXCLUDED.is_system_permission;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'dashboard.read',
  'reports.sales.read',
  'reports.cash.read',
  'reports.stock.read',
  'reports.margins.read'
)
WHERE r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_sales_tenant_site_status_validated ON sales(tenant_id, site_id, status, validated_at);
CREATE INDEX IF NOT EXISTS idx_sale_items_tenant_product ON sale_items(tenant_id, product_id);
CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site_opened ON cash_sessions(tenant_id, site_id, opened_at);
CREATE INDEX IF NOT EXISTS idx_cash_movements_tenant_site_type_created ON cash_movements(tenant_id, site_id, movement_type, created_at);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_site_created ON stock_movements(tenant_id, site_id, created_at);

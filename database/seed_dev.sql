-- BAR ERP SAAS - seed DEV Sprint 5.1
-- Identifiants locaux :
--   email: admin@bar.local
--   password: admin123

BEGIN;

INSERT INTO tenants (tenant_code, tenant_name, tenant_type, legal_name, phone, email, country, city)
VALUES ('BAR_DEMO', 'Bar Demo', 'PHARMACY', 'Bar Demo SARL', '+243000000000', 'contact@bar.local', 'RDC', 'Lubumbashi')
ON CONFLICT (tenant_code) DO UPDATE
SET tenant_name = EXCLUDED.tenant_name,
    tenant_type = EXCLUDED.tenant_type,
    legal_name = EXCLUDED.legal_name;

INSERT INTO sites (
  tenant_id,
  site_code,
  site_name,
  site_type,
  address,
  phone
)
SELECT
  t.tenant_id,
  'BAR-DEMO-01',
  'Bar Demo Principal',
  'PHARMACY',
  'Lubumbashi',
  '+243000000001'
FROM tenants t
WHERE t.tenant_code = 'BAR_DEMO'
ON CONFLICT (site_code) DO UPDATE
SET site_name = EXCLUDED.site_name,
    tenant_id = EXCLUDED.tenant_id,
    site_type = EXCLUDED.site_type;

INSERT INTO roles (tenant_id, role_name, description, is_active)
SELECT tenant_id, 'ADMIN', 'Administrateur BAR ERP SAAS', TRUE
FROM tenants
WHERE tenant_code = 'BAR_DEMO'
ON CONFLICT (tenant_id, role_name) DO UPDATE
SET description = EXCLUDED.description,
    is_active = TRUE;

INSERT INTO permissions (permission_code, permission_name, module_name, is_system_permission) VALUES
  ('audit.read', 'Voir le journal audit', 'audit', TRUE),
  ('dashboard.read', 'Voir le dashboard', 'dashboard', TRUE),
  ('expenses.read', 'Voir les depenses', 'expenses', TRUE),
  ('permissions.read', 'Voir les permissions', 'permissions', TRUE),
  ('permissions.create', 'Creer les permissions', 'permissions', TRUE),
  ('permissions.update', 'Modifier les permissions', 'permissions', TRUE),
  ('permissions.delete', 'Supprimer les permissions', 'permissions', TRUE),
  ('pos.read', 'Acceder au POS', 'pos', TRUE),
  ('pos.sale.create', 'Creer une vente POS', 'pos', TRUE),
  ('pos.sale.update', 'Modifier une vente POS', 'pos', TRUE),
  ('pos.sale.validate', 'Valider une vente POS', 'pos', TRUE),
  ('pos.sale.cancel', 'Annuler une vente POS', 'pos', TRUE),
  ('pos.ticket.read', 'Lire les tickets POS', 'pos', TRUE),
  ('categories.read', 'Voir les categories', 'categories', TRUE),
  ('categories.create', 'Creer les categories', 'categories', TRUE),
  ('categories.update', 'Modifier les categories', 'categories', TRUE),
  ('categories.delete', 'Desactiver les categories', 'categories', TRUE),
  ('reports.read', 'Voir les rapports', 'reports', TRUE),
  ('products.read', 'Voir les produits', 'products', TRUE),
  ('products.create', 'Creer les produits', 'products', TRUE),
  ('products.update', 'Modifier les produits', 'products', TRUE),
  ('products.delete', 'Desactiver les produits', 'products', TRUE),
  ('suppliers.read', 'Voir les fournisseurs', 'suppliers', TRUE),
  ('suppliers.create', 'Creer les fournisseurs', 'suppliers', TRUE),
  ('suppliers.update', 'Modifier les fournisseurs', 'suppliers', TRUE),
  ('suppliers.delete', 'Desactiver les fournisseurs', 'suppliers', TRUE),
  ('purchases.read', 'Voir les achats', 'purchases', TRUE),
  ('purchases.create', 'Creer les achats', 'purchases', TRUE),
  ('purchases.update', 'Modifier les achats', 'purchases', TRUE),
  ('purchases.delete', 'Supprimer les lignes achat', 'purchases', TRUE),
  ('purchases.validate', 'Valider les achats', 'purchases', TRUE),
  ('purchases.cancel', 'Annuler les achats', 'purchases', TRUE),
  ('stock.read', 'Voir le stock', 'stock', TRUE),
  ('stock.movements.read', 'Voir les mouvements stock', 'stock', TRUE),
  ('stock.manual_in', 'Faire une entree manuelle', 'stock', TRUE),
  ('stock.manual_out', 'Faire une sortie manuelle', 'stock', TRUE),
  ('stock.adjust', 'Ajuster le stock', 'stock', TRUE),
  ('sales.read', 'Voir les ventes', 'sales', TRUE),
  ('sales.summary.read', 'Voir le resume des ventes', 'sales', TRUE),
  ('cash.read', 'Voir la caisse', 'cash', TRUE),
  ('cash.open', 'Ouvrir la caisse', 'cash', TRUE),
  ('cash.close', 'Fermer la caisse', 'cash', TRUE),
  ('cash.movements.read', 'Voir les mouvements caisse', 'cash', TRUE),
  ('cash.expense.create', 'Creer une depense caisse', 'cash', TRUE),
  ('reports.sales.read', 'Voir le rapport ventes', 'reports', TRUE),
  ('reports.cash.read', 'Voir le rapport caisse', 'reports', TRUE),
  ('reports.stock.read', 'Voir le rapport stock', 'reports', TRUE),
  ('reports.margins.read', 'Voir le rapport marges', 'reports', TRUE),
  ('settings.read', 'Voir les parametres', 'settings', TRUE),
  ('settings.update', 'Modifier les parametres', 'settings', TRUE),
  ('tenants.read', 'Voir les tenants', 'tenants', TRUE),
  ('sites.read', 'Voir les sites', 'sites', TRUE),
  ('sites.create', 'Creer les sites', 'sites', TRUE),
  ('sites.update', 'Modifier les sites', 'sites', TRUE),
  ('sites.delete', 'Supprimer les sites', 'sites', TRUE),
  ('users.read', 'Voir les utilisateurs', 'users', TRUE),
  ('users.create', 'Creer les utilisateurs', 'users', TRUE),
  ('users.update', 'Modifier les utilisateurs', 'users', TRUE),
  ('users.delete', 'Supprimer les utilisateurs', 'users', TRUE),
  ('roles.read', 'Voir les roles', 'roles', TRUE),
  ('roles.create', 'Creer les roles', 'roles', TRUE),
  ('roles.update', 'Modifier les roles', 'roles', TRUE),
  ('roles.delete', 'Supprimer les roles', 'roles', TRUE),
  ('roles.assign_permissions', 'Assigner les permissions du role', 'roles', TRUE),
  ('audit.read', 'Voir les journaux audit', 'audit', TRUE)
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_name = EXCLUDED.module_name,
    is_system_permission = EXCLUDED.is_system_permission;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
JOIN tenants t ON t.tenant_id = r.tenant_id
JOIN permissions p ON p.permission_code IN (
  'audit.read',
  'dashboard.read',
  'expenses.read',
  'permissions.read',
  'permissions.create',
  'permissions.update',
  'permissions.delete',
  'pos.read',
  'pos.sale.create',
  'pos.sale.update',
  'pos.sale.validate',
  'pos.sale.cancel',
  'pos.ticket.read',
  'categories.read',
  'categories.create',
  'categories.update',
  'categories.delete',
  'products.read',
  'products.create',
  'products.update',
  'products.delete',
  'suppliers.read',
  'suppliers.create',
  'suppliers.update',
  'suppliers.delete',
  'purchases.read',
  'purchases.create',
  'purchases.update',
  'purchases.delete',
  'purchases.validate',
  'purchases.cancel',
  'stock.read',
  'stock.movements.read',
  'stock.manual_in',
  'stock.manual_out',
  'stock.adjust',
  'sales.read',
  'sales.summary.read',
  'cash.read',
  'cash.open',
  'cash.close',
  'cash.movements.read',
  'cash.expense.create',
  'reports.read',
  'reports.sales.read',
  'reports.cash.read',
  'reports.stock.read',
  'reports.margins.read',
  'settings.read',
  'settings.update',
  'tenants.read',
  'sites.read',
  'sites.create',
  'sites.update',
  'sites.delete',
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
  'roles.read',
  'roles.create',
  'roles.update',
  'roles.delete',
  'roles.assign_permissions'
)
WHERE t.tenant_code = 'BAR_DEMO'
  AND r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

UPDATE users
SET tenant_id = COALESCE((SELECT tenant_id FROM tenants WHERE tenant_code = 'BAR_DEMO' LIMIT 1), tenant_id),
    site_id = COALESCE((SELECT s.site_id FROM sites s WHERE s.site_code = 'BAR-DEMO-01' LIMIT 1), site_id),
    role_id = COALESCE((SELECT r.role_id FROM roles r WHERE r.role_name = 'ADMIN' AND r.tenant_id = (SELECT tenant_id FROM tenants WHERE tenant_code = 'BAR_DEMO' LIMIT 1) LIMIT 1), role_id),
    full_name = 'Admin Bar Demo',
    username = 'admin',
    email = 'admin@bar.local',
    phone = '+243000000002',
    is_active = TRUE,
  password_hash = '$2a$10$9CCIOSe/1Tv3Hn2f5C6W4Ob.KAFlu6/2UNGboTki0PNxgMpC2D4wO'
WHERE LOWER(email) = 'admin@bar.local';

INSERT INTO users (
  tenant_id,
  site_id,
  role_id,
  full_name,
  username,
  email,
  phone,
  password_hash,
  is_active
)
SELECT
  t.tenant_id,
  s.site_id,
  r.role_id,
  'Admin Bar Demo',
  'admin',
  'admin@bar.local',
  '+243000000002',
  '$2a$10$9CCIOSe/1Tv3Hn2f5C6W4Ob.KAFlu6/2UNGboTki0PNxgMpC2D4wO',
  TRUE
FROM tenants t
JOIN sites s ON s.tenant_id = t.tenant_id AND s.site_code = 'BAR-DEMO-01'
JOIN roles r ON r.tenant_id = t.tenant_id AND r.role_name = 'ADMIN'
WHERE t.tenant_code = 'BAR_DEMO'
  AND NOT EXISTS (
    SELECT 1 FROM users u WHERE LOWER(u.email) = 'admin@bar.local'
  );

COMMIT;

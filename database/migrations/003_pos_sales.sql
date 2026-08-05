-- BAR ERP SAAS - Migration 003
-- Sprint 3: POS, ventes, paiement et ticket.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

BEGIN;

CREATE TABLE IF NOT EXISTS sales (
  sale_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id),
  sale_number VARCHAR(80) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  change_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(30),
  notes TEXT,
  created_by UUID REFERENCES users(user_id),
  validated_by UUID REFERENCES users(user_id),
  validated_at TIMESTAMP,
  sold_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, sale_number)
);

ALTER TABLE sales ADD COLUMN IF NOT EXISTS change_amount NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS validated_by UUID REFERENCES users(user_id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS validated_at TIMESTAMP;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS sold_at TIMESTAMP;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_status' AND conrelid = 'sales'::regclass
  ) AND NOT EXISTS (
    SELECT 1 FROM sales WHERE status IS NULL OR status NOT IN ('DRAFT', 'VALIDATED', 'CANCELLED')
  ) THEN
    ALTER TABLE sales ADD CONSTRAINT chk_sales_status CHECK (status IN ('DRAFT', 'VALIDATED', 'CANCELLED'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_payment_method' AND conrelid = 'sales'::regclass
  ) AND NOT EXISTS (
    SELECT 1 FROM sales
    WHERE payment_method IS NOT NULL AND payment_method NOT IN ('CASH', 'MOBILE_MONEY', 'CARD', 'OTHER')
  ) THEN
    ALTER TABLE sales ADD CONSTRAINT chk_sales_payment_method
      CHECK (payment_method IS NULL OR payment_method IN ('CASH', 'MOBILE_MONEY', 'CARD', 'OTHER'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sale_items (
  sale_item_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES sales(sale_id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(product_id),
  quantity NUMERIC(14,3) NOT NULL,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS unit_price NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS line_total NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_sales_tenant_site ON sales(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_validated_at ON sales(validated_at);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(tenant_id, sale_id);

INSERT INTO permissions (permission_code, permission_name, module_name, is_system_permission) VALUES
  ('pos.read', 'Acceder au POS', 'pos', TRUE),
  ('pos.sale.create', 'Creer une vente POS', 'pos', TRUE),
  ('pos.sale.update', 'Modifier une vente POS', 'pos', TRUE),
  ('pos.sale.validate', 'Valider une vente POS', 'pos', TRUE),
  ('pos.sale.cancel', 'Annuler une vente POS', 'pos', TRUE),
  ('pos.ticket.read', 'Lire les tickets POS', 'pos', TRUE),
  ('sales.read', 'Voir les ventes', 'sales', TRUE),
  ('sales.summary.read', 'Voir le resume des ventes', 'sales', TRUE)
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_name = EXCLUDED.module_name,
    is_system_permission = EXCLUDED.is_system_permission;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'pos.read',
  'pos.sale.create',
  'pos.sale.update',
  'pos.sale.validate',
  'pos.sale.cancel',
  'pos.ticket.read',
  'sales.read',
  'sales.summary.read'
)
WHERE UPPER(r.role_name) = 'ADMIN'
ON CONFLICT DO NOTHING;

COMMIT;

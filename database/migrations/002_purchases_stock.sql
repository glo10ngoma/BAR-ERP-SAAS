-- BAR ERP SAAS - Migration 002
-- Sprint 2: achats, stock et mouvements.
-- Idempotente autant que possible et sans suppression de donnees.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

BEGIN;

CREATE TABLE IF NOT EXISTS purchases (
  purchase_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID REFERENCES sites(site_id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
  reference VARCHAR(80),
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  purchase_date TIMESTAMP,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES users(user_id),
  validated_by UUID REFERENCES users(user_id),
  validated_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE purchases ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES sites(site_id) ON DELETE SET NULL;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES suppliers(supplier_id) ON DELETE SET NULL;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS reference VARCHAR(80);
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'DRAFT';
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS purchase_date TIMESTAMP;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS total_amount NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(user_id);
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS validated_by UUID REFERENCES users(user_id);
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS validated_at TIMESTAMP;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'purchases' AND column_name = 'purchased_at'
  ) THEN
    EXECUTE 'UPDATE purchases SET purchase_date = COALESCE(purchase_date, purchased_at)';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_purchases_status'
      AND conrelid = 'purchases'::regclass
  ) AND NOT EXISTS (
    SELECT 1 FROM purchases
    WHERE status IS NULL OR status NOT IN ('DRAFT', 'VALIDATED', 'CANCELLED')
  ) THEN
    ALTER TABLE purchases
      ADD CONSTRAINT chk_purchases_status CHECK (status IN ('DRAFT', 'VALIDATED', 'CANCELLED'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS purchase_items (
  purchase_item_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES purchases(purchase_id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(product_id),
  quantity NUMERIC(14,3) NOT NULL,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(product_id);
ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS total_cost NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'purchase_items' AND column_name = 'line_total'
  ) THEN
    EXECUTE 'UPDATE purchase_items SET total_cost = COALESCE(NULLIF(total_cost, 0), line_total, quantity * unit_cost)';
  ELSE
    UPDATE purchase_items SET total_cost = quantity * unit_cost WHERE total_cost = 0;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS stocks (
  stock_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE stocks ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES sites(site_id) ON DELETE CASCADE;
ALTER TABLE stocks ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(product_id) ON DELETE CASCADE;
ALTER TABLE stocks ADD COLUMN IF NOT EXISTS quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE stocks ADD COLUMN IF NOT EXISTS min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE stocks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stocks_tenant_site_product_unique'
      AND conrelid = 'stocks'::regclass
  ) AND NOT EXISTS (
    SELECT 1
    FROM stocks
    GROUP BY tenant_id, site_id, product_id
    HAVING COUNT(*) > 1
  ) THEN
    ALTER TABLE stocks
      ADD CONSTRAINT stocks_tenant_site_product_unique UNIQUE (tenant_id, site_id, product_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS stock_movements (
  movement_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(product_id),
  movement_type VARCHAR(40) NOT NULL,
  quantity NUMERIC(14,3) NOT NULL,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_type VARCHAR(60),
  reference_id UUID,
  notes TEXT,
  created_by UUID REFERENCES users(user_id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES sites(site_id) ON DELETE CASCADE;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(product_id);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS movement_type VARCHAR(40);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS reference_type VARCHAR(60);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS reference_id UUID;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(user_id);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'stock_movements' AND column_name = 'source_type'
  ) THEN
    EXECUTE 'UPDATE stock_movements SET reference_type = COALESCE(reference_type, source_type)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'stock_movements' AND column_name = 'source_id'
  ) THEN
    EXECUTE 'UPDATE stock_movements SET reference_id = COALESCE(reference_id, source_id)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'stock_movements' AND column_name = 'reason'
  ) THEN
    EXECUTE 'UPDATE stock_movements SET notes = COALESCE(notes, reason)';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_stock_movement_type'
      AND conrelid = 'stock_movements'::regclass
  ) AND NOT EXISTS (
    SELECT 1 FROM stock_movements
    WHERE movement_type IS NULL
       OR movement_type NOT IN ('PURCHASE_IN','MANUAL_IN','MANUAL_OUT','SALE_OUT','ADJUSTMENT_IN','ADJUSTMENT_OUT')
  ) THEN
    ALTER TABLE stock_movements
      ADD CONSTRAINT chk_stock_movement_type
      CHECK (movement_type IN ('PURCHASE_IN','MANUAL_IN','MANUAL_OUT','SALE_OUT','ADJUSTMENT_IN','ADJUSTMENT_OUT'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_purchases_tenant_site ON purchases(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(tenant_id, purchase_id);
CREATE INDEX IF NOT EXISTS idx_stocks_tenant_site ON stocks(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_stocks_product ON stocks(tenant_id, product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_site ON stock_movements(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(tenant_id, product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON stock_movements(created_at);

INSERT INTO permissions (permission_code, permission_name, module_name, is_system_permission) VALUES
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
  ('stock.adjust', 'Ajuster le stock', 'stock', TRUE)
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_name = EXCLUDED.module_name,
    is_system_permission = EXCLUDED.is_system_permission;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
JOIN permissions p ON p.permission_code IN (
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
  'stock.adjust'
)
WHERE UPPER(r.role_name) = 'ADMIN'
ON CONFLICT DO NOTHING;

COMMIT;

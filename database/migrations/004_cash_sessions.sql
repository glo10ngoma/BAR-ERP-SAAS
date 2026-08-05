-- BAR ERP SAAS - Migration 004
-- Mini Sprint 3.1 : sessions de caisse connectees au POS.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS cash_sessions (
  cash_session_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id),
  opened_by UUID REFERENCES users(user_id),
  closed_by UUID REFERENCES users(user_id),
  opening_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  closing_amount NUMERIC(14,2),
  expected_amount NUMERIC(14,2),
  difference_amount NUMERIC(14,2),
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  notes TEXT,
  opened_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMP
);

ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS expected_amount NUMERIC(14,2);
ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS difference_amount NUMERIC(14,2);
ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_cash_sessions_status'
  ) AND NOT EXISTS (
    SELECT 1 FROM cash_sessions WHERE status NOT IN ('OPEN', 'CLOSED')
  ) THEN
    ALTER TABLE cash_sessions ADD CONSTRAINT chk_cash_sessions_status CHECK (status IN ('OPEN', 'CLOSED'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS cash_movements (
  cash_movement_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id),
  cash_session_id UUID REFERENCES cash_sessions(cash_session_id) ON DELETE SET NULL,
  sale_id UUID REFERENCES sales(sale_id) ON DELETE SET NULL,
  movement_type VARCHAR(40) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  reason TEXT,
  category VARCHAR(100),
  created_by UUID REFERENCES users(user_id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS sale_id UUID REFERENCES sales(sale_id) ON DELETE SET NULL;
ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS category VARCHAR(100);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_cash_movement_type'
  ) AND NOT EXISTS (
    SELECT 1 FROM cash_movements WHERE movement_type NOT IN ('SALE_PAYMENT','EXPENSE_OUT','CASH_IN','CASH_OUT','ADJUSTMENT')
  ) THEN
    ALTER TABLE cash_movements ADD CONSTRAINT chk_cash_movement_type CHECK (movement_type IN ('SALE_PAYMENT','EXPENSE_OUT','CASH_IN','CASH_OUT','ADJUSTMENT'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_cash_movement_amount'
  ) AND NOT EXISTS (
    SELECT 1 FROM cash_movements WHERE amount < 0
  ) THEN
    ALTER TABLE cash_movements ADD CONSTRAINT chk_cash_movement_amount CHECK (amount >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site ON cash_sessions(tenant_id, site_id);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'ux_cash_sessions_one_open_user_site'
  ) AND NOT EXISTS (
    SELECT 1
    FROM cash_sessions
    WHERE status = 'OPEN'
    GROUP BY tenant_id, site_id, opened_by
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX ux_cash_sessions_one_open_user_site ON cash_sessions(tenant_id, site_id, opened_by) WHERE status = 'OPEN';
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_cash_movements_session ON cash_movements(tenant_id, site_id, cash_session_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_sale ON cash_movements(tenant_id, sale_id);

INSERT INTO permissions (permission_code, permission_name, module_name, is_system_permission) VALUES
  ('cash.read', 'Voir la caisse', 'cash', TRUE),
  ('cash.open', 'Ouvrir la caisse', 'cash', TRUE),
  ('cash.close', 'Fermer la caisse', 'cash', TRUE),
  ('cash.movements.read', 'Voir les mouvements caisse', 'cash', TRUE),
  ('cash.expense.create', 'Creer une depense caisse', 'cash', TRUE)
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_name = EXCLUDED.module_name,
    is_system_permission = EXCLUDED.is_system_permission;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'cash.read',
  'cash.open',
  'cash.close',
  'cash.movements.read',
  'cash.expense.create'
)
WHERE r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

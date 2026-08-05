-- BAR ERP SAAS - Migration 006
-- Align suppliers table with application schema without destructive changes.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS supplier_name VARCHAR(180),
  ADD COLUMN IF NOT EXISTS supplier_code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS name VARCHAR(180),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS email VARCHAR(150),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS contact_person VARCHAR(150),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS site_id UUID;

ALTER TABLE suppliers ALTER COLUMN supplier_name DROP NOT NULL;
ALTER TABLE suppliers ALTER COLUMN supplier_code DROP NOT NULL;

UPDATE suppliers
SET
  supplier_code = COALESCE(NULLIF(TRIM(supplier_code), ''), CONCAT('SUP-', SUBSTRING(supplier_id::text, 1, 10)))
WHERE
  supplier_code IS NULL
  OR TRIM(supplier_code) = '';

UPDATE suppliers
SET
  name = COALESCE(NULLIF(TRIM(name), ''), NULLIF(TRIM(supplier_name), ''), NULLIF(TRIM(supplier_code), ''), 'Fournisseur'),
  phone = NULLIF(TRIM(COALESCE(phone, '')), ''),
  email = NULLIF(TRIM(COALESCE(email, '')), ''),
  address = NULLIF(TRIM(COALESCE(address, '')), ''),
  is_active = COALESCE(is_active, TRUE),
  created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
  updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
WHERE
  name IS NULL
  OR TRIM(name) = ''
  OR phone IS DISTINCT FROM NULLIF(TRIM(COALESCE(phone, '')), '')
  OR email IS DISTINCT FROM NULLIF(TRIM(COALESCE(email, '')), '')
  OR address IS DISTINCT FROM NULLIF(TRIM(COALESCE(address, '')), '')
  OR is_active IS NULL
  OR created_at IS NULL
  OR updated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant ON suppliers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_name ON suppliers(tenant_id, name);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM suppliers
    WHERE tenant_id IS NULL
  ) THEN
    ALTER TABLE suppliers ALTER COLUMN tenant_id SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'suppliers'
      AND column_name = 'tenant_id'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'suppliers_tenant_id_fkey'
      AND conrelid = 'suppliers'::regclass
  ) THEN
    ALTER TABLE suppliers
      ADD CONSTRAINT suppliers_tenant_id_fkey
      FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='suppliers' AND column_name='site_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='sites'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'suppliers_site_id_fkey'
      AND conrelid = 'suppliers'::regclass
  ) THEN
    ALTER TABLE suppliers
      ADD CONSTRAINT suppliers_site_id_fkey
      FOREIGN KEY (site_id) REFERENCES sites(site_id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='suppliers' AND column_name='created_by'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='users'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'suppliers_created_by_fkey'
      AND conrelid = 'suppliers'::regclass
  ) THEN
    ALTER TABLE suppliers
      ADD CONSTRAINT suppliers_created_by_fkey
      FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE tablename='suppliers' AND indexname='ux_suppliers_tenant_name'
  ) THEN
    IF NOT EXISTS (
      SELECT tenant_id, LOWER(TRIM(name))
      FROM suppliers
      WHERE tenant_id IS NOT NULL
        AND name IS NOT NULL
        AND TRIM(name) <> ''
      GROUP BY tenant_id, LOWER(TRIM(name))
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX ux_suppliers_tenant_name
        ON suppliers (tenant_id, LOWER(TRIM(name)))
        WHERE name IS NOT NULL AND TRIM(name) <> '';
    END IF;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE tablename='suppliers' AND indexname='ux_suppliers_tenant_email'
  ) THEN
    IF NOT EXISTS (
      SELECT tenant_id, LOWER(TRIM(email))
      FROM suppliers
      WHERE tenant_id IS NOT NULL
        AND email IS NOT NULL
        AND TRIM(email) <> ''
      GROUP BY tenant_id, LOWER(TRIM(email))
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX ux_suppliers_tenant_email
        ON suppliers (tenant_id, LOWER(TRIM(email)))
        WHERE email IS NOT NULL AND TRIM(email) <> '';
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION trg_suppliers_set_updated_at()
RETURNS TRIGGER AS $fn$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$fn$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_suppliers_touch_updated_at'
      AND tgrelid = 'suppliers'::regclass
  ) THEN
    CREATE TRIGGER trg_suppliers_touch_updated_at
      BEFORE UPDATE ON suppliers
      FOR EACH ROW
      EXECUTE FUNCTION trg_suppliers_set_updated_at();
  END IF;
END $$;

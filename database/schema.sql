-- BAR ERP SAAS - schema Sprint 1
-- Socle multi-tenant PostgreSQL/Supabase pour gestion de bar.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS tenants (
  tenant_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_code VARCHAR(50) NOT NULL UNIQUE,
  tenant_name VARCHAR(150) NOT NULL,
  tenant_type VARCHAR(50) NOT NULL DEFAULT 'BAR',
  legal_name VARCHAR(200),
  phone VARCHAR(50),
  email VARCHAR(150),
  country VARCHAR(80) NOT NULL DEFAULT 'RDC',
  city VARCHAR(100),
  subscription_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sites (
  site_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_code VARCHAR(50) NOT NULL UNIQUE,
  site_name VARCHAR(150) NOT NULL,
  site_type VARCHAR(50) NOT NULL DEFAULT 'BAR',
  address TEXT,
  phone VARCHAR(50),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS roles (
  role_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  role_name VARCHAR(80) NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, role_name)
);

CREATE TABLE IF NOT EXISTS permissions (
  permission_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  permission_code VARCHAR(120) NOT NULL UNIQUE,
  permission_name VARCHAR(150) NOT NULL,
  module_name VARCHAR(80) NOT NULL,
  description TEXT,
  is_system_permission BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID REFERENCES sites(site_id) ON DELETE SET NULL,
  role_id UUID REFERENCES roles(role_id) ON DELETE SET NULL,
  full_name VARCHAR(160) NOT NULL,
  username VARCHAR(80) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(50),
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, username),
  UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS product_categories (
  category_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS products (
  product_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  category_id UUID REFERENCES product_categories(category_id) ON DELETE SET NULL,
  sku VARCHAR(80),
  barcode VARCHAR(80),
  name VARCHAR(180) NOT NULL,
  description TEXT,
  image_url TEXT,
  product_type VARCHAR(50) NOT NULL DEFAULT 'STANDARD',
  unit VARCHAR(30) NOT NULL DEFAULT 'piece',
  purchase_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  sale_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  min_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, sku),
  UNIQUE (tenant_id, barcode),
  CONSTRAINT chk_products_prices CHECK (sale_price >= 0 AND purchase_price >= 0 AND sale_price >= purchase_price)
);

CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  phone VARCHAR(50),
  email VARCHAR(150),
  address TEXT,
  contact_person VARCHAR(150),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, name)
);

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
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_purchases_status CHECK (status IN ('DRAFT', 'VALIDATED', 'CANCELLED'))
);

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

CREATE TABLE IF NOT EXISTS stocks (
  stock_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, site_id, product_id)
);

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
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_stock_movement_type CHECK (movement_type IN ('PURCHASE_IN','MANUAL_IN','MANUAL_OUT','SALE_OUT','ADJUSTMENT_IN','ADJUSTMENT_OUT'))
);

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
  UNIQUE (tenant_id, sale_number),
  CONSTRAINT chk_sales_status CHECK (status IN ('DRAFT', 'VALIDATED', 'CANCELLED')),
  CONSTRAINT chk_sales_payment_method CHECK (payment_method IS NULL OR payment_method IN ('CASH', 'MOBILE_MONEY', 'CARD', 'OTHER'))
);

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
  closed_at TIMESTAMP,
  CONSTRAINT chk_cash_sessions_status CHECK (status IN ('OPEN', 'CLOSED'))
);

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
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_cash_movement_type CHECK (movement_type IN ('SALE_PAYMENT','EXPENSE_OUT','CASH_IN','CASH_OUT','ADJUSTMENT')),
  CONSTRAINT chk_cash_movement_amount CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS expenses (
  expense_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID REFERENCES sites(site_id) ON DELETE SET NULL,
  category VARCHAR(100) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  description TEXT,
  spent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES users(user_id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  setting_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  site_id UUID REFERENCES sites(site_id) ON DELETE CASCADE,
  site_id_key UUID GENERATED ALWAYS AS (COALESCE(site_id, '00000000-0000-0000-0000-000000000000'::uuid)) STORED,
  business_name VARCHAR(180) NOT NULL,
  address TEXT,
  phone VARCHAR(50),
  currency VARCHAR(3) NOT NULL DEFAULT 'CDF',
  receipt_footer TEXT,
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tax_rate NUMERIC(7,3) NOT NULL DEFAULT 0,
  logo_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, site_id_key),
  CONSTRAINT chk_settings_currency CHECK (currency IN ('CDF', 'USD')),
  CONSTRAINT chk_settings_tax_rate CHECK (tax_rate >= 0)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_log_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(tenant_id) ON DELETE SET NULL,
  user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(120),
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sites_tenant ON sites(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_categories_tenant ON product_categories(tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_tenant ON suppliers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_stocks_tenant_site ON stocks(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_site ON stock_movements(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_site ON sales(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_site_status_validated ON sales(tenant_id, site_id, status, validated_at);
CREATE INDEX IF NOT EXISTS idx_sale_items_tenant_product ON sale_items(tenant_id, product_id);
CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site ON cash_sessions(tenant_id, site_id);
CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site_opened ON cash_sessions(tenant_id, site_id, opened_at);
CREATE UNIQUE INDEX IF NOT EXISTS ux_cash_sessions_one_open_user_site ON cash_sessions(tenant_id, site_id, opened_by) WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS idx_cash_movements_session ON cash_movements(tenant_id, site_id, cash_session_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_sale ON cash_movements(tenant_id, sale_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_tenant_site_type_created ON cash_movements(tenant_id, site_id, movement_type, created_at);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_site_created ON stock_movements(tenant_id, site_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON audit_logs(tenant_id);

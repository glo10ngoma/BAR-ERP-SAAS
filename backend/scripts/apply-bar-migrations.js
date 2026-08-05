const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const root = path.resolve(__dirname, '..', '..');
const migrations = [
  { name: 'database/schema.sql', description: 'schema_initial' },
  { name: 'database/migrations/002_purchases_stock.sql' },
  { name: 'database/migrations/003_pos_sales.sql' },
  { name: 'database/migrations/004_cash_sessions.sql' },
  { name: 'database/migrations/005_dashboard_reports.sql' },
  { name: 'database/migrations/006_fix_suppliers_alignment.sql' },
  { name: 'database/migrations/007_align_bar_admin_permissions.sql' },
  { name: 'database/migrations/008_fix_purchase_items_alignment.sql' },
  { name: 'database/migrations/009_fix_stock_alignment.sql' },
  { name: 'database/migrations/010_fix_stock_movements_alignment.sql' },
  { name: 'database/migrations/011_fix_cash_sessions_alignment.sql' },
];

async function ensureSchemaMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGSERIAL PRIMARY KEY,
      migration_name TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function isApplied(client, migrationName) {
  const result = await client.query(
    'SELECT 1 FROM schema_migrations WHERE migration_name = $1',
    [migrationName],
  );
  return result.rows.length > 0;
}

async function markApplied(client, migrationName) {
  await client.query(
    'INSERT INTO schema_migrations (migration_name) VALUES ($1)',
    [migrationName],
  );
}

async function tableExists(client, tableName) {
  const result = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
    [tableName],
  );
  return result.rows.length > 0;
}

async function columnExists(client, tableName, columnName) {
  const result = await client.query(
    `SELECT 1
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
        AND column_name = $2`,
    [tableName, columnName],
  );
  return result.rows.length > 0;
}

async function hasAnyTables(client, tableNames) {
  for (const tableName of tableNames) {
    if (await tableExists(client, tableName)) {
      return true;
    }
  }
  return false;
}

async function isBarSchemaCompatible(client) {
  const requiredTables = ['tenants', 'users', 'products', 'product_categories'];
  const requiredProductColumns = [
    ['stocks', 'product_id'],
    ['purchase_items', 'product_id'],
    ['stock_movements', 'product_id'],
    ['sale_items', 'product_id'],
  ];

  for (const tableName of requiredTables) {
    if (!(await tableExists(client, tableName))) {
      return false;
    }
  }

  for (const [tableName, columnName] of requiredProductColumns) {
    if (await tableExists(client, tableName) && !(await columnExists(client, tableName, columnName))) {
      return false;
    }
  }

  return true;
}

async function runCompatibilityBridge(client) {
  const hasLegacyShape = await hasAnyTables(client, [
    'articles',
    'lots',
    'purchase_items',
    'sale_items',
    'stock_movements',
  ]);

  if (!hasLegacyShape) {
    return;
  }

  console.log('compat: application du bridge legacy BAR (creation product_categories, products et colonnes product_id)');

  await client.query(`
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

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
      CONSTRAINT chk_products_prices CHECK (sale_price >= 0 AND purchase_price >= 0 AND sale_price >= purchase_price)
    );

    CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id);
  `);

  if (await tableExists(client, 'categories')) {
    await client.query(`
      INSERT INTO product_categories (category_id, tenant_id, name, description, is_active)
      SELECT
        c.category_id,
        c.tenant_id,
        COALESCE(NULLIF(c.category_name, ''), c.category_code, 'Categorie'),
        c.description,
        COALESCE(c.is_active, TRUE)
      FROM categories c
      ON CONFLICT (tenant_id, name) DO NOTHING;
    `);
  }

  if (await tableExists(client, 'articles')) {
    await client.query(`
      INSERT INTO products (
        product_id,
        tenant_id,
        category_id,
        sku,
        barcode,
        name,
        description,
        image_url,
        product_type,
        unit,
        purchase_price,
        sale_price,
        min_stock,
        is_active,
        created_at,
        updated_at
      )
      SELECT
        a.article_id,
        a.tenant_id,
        a.category_id,
        a.article_code,
        a.barcode,
        a.commercial_name,
        NULL,
        NULL,
        'STANDARD',
        COALESCE(NULLIF(a.packaging, ''), 'piece'),
        COALESCE(a.default_stock_min, 0),
        COALESCE(a.default_stock_min, 0),
        COALESCE(a.default_stock_min, 0),
        COALESCE(a.is_active, TRUE),
        COALESCE(a.created_at, NOW()),
        COALESCE(a.updated_at, NOW())
      FROM articles a
      ON CONFLICT (product_id) DO UPDATE
        SET tenant_id = EXCLUDED.tenant_id,
            category_id = COALESCE(products.category_id, EXCLUDED.category_id),
            name = COALESCE(products.name, EXCLUDED.name),
            is_active = COALESCE(products.is_active, EXCLUDED.is_active),
            updated_at = GREATEST(products.updated_at, EXCLUDED.updated_at);
    `);
  }

  if (await tableExists(client, 'purchase_items')) {
    await client.query(`
      ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS product_id UUID;
      UPDATE purchase_items
      SET product_id = COALESCE(product_id, article_id)
      WHERE product_id IS NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'purchase_items' AND column_name = 'article_id'
      ) AND article_id IS NOT NULL;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON purchase_items(tenant_id, product_id);');
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='purchase_items' AND column_name='product_id'
        )
          AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname='fk_purchase_items_product_id' AND conrelid='purchase_items'::regclass
          ) THEN
            ALTER TABLE purchase_items ADD CONSTRAINT fk_purchase_items_product_id
            FOREIGN KEY (product_id) REFERENCES products(product_id) NOT VALID;
        END IF;
      END $$;
    `);
  }

  if (await tableExists(client, 'sale_items')) {
    await client.query(`
      ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS product_id UUID;
      UPDATE sale_items
      SET product_id = COALESCE(product_id, article_id)
      WHERE product_id IS NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'sale_items' AND column_name = 'article_id'
        )
        AND article_id IS NOT NULL;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_sale_items_tenant_product ON sale_items(tenant_id, product_id);');
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='sale_items' AND column_name='product_id'
        )
          AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname='fk_sale_items_product_id' AND conrelid='sale_items'::regclass
          ) THEN
            ALTER TABLE sale_items ADD CONSTRAINT fk_sale_items_product_id
            FOREIGN KEY (product_id) REFERENCES products(product_id) NOT VALID;
        END IF;
      END $$;
    `);
  }

  if (await tableExists(client, 'stock_movements')) {
    await client.query(`
      ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS product_id UUID;
      UPDATE stock_movements
      SET product_id = COALESCE(product_id, article_id)
      WHERE product_id IS NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'stock_movements' AND column_name = 'article_id'
        )
        AND article_id IS NOT NULL;
    `);

    if (await tableExists(client, 'lots')) {
      await client.query(`
        UPDATE stock_movements sm
        SET product_id = COALESCE(sm.product_id, l.article_id)
        FROM lots l
        WHERE sm.lot_id = l.lot_id AND sm.product_id IS NULL;
      `);
    }

    await client.query('CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(tenant_id, product_id);');
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='stock_movements' AND column_name='product_id'
        )
          AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname='fk_stock_movements_product_id' AND conrelid='stock_movements'::regclass
          ) THEN
            ALTER TABLE stock_movements ADD CONSTRAINT fk_stock_movements_product_id
            FOREIGN KEY (product_id) REFERENCES products(product_id) NOT VALID;
        END IF;
      END $$;
    `);
  }

  if (await tableExists(client, 'stocks')) {
    await client.query(`
      ALTER TABLE stocks ADD COLUMN IF NOT EXISTS product_id UUID;
      CREATE INDEX IF NOT EXISTS idx_stocks_product ON stocks(tenant_id, product_id);
      CREATE INDEX IF NOT EXISTS idx_stocks_tenant_site ON stocks(tenant_id, site_id);

      ALTER TABLE stocks ADD COLUMN IF NOT EXISTS quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
      ALTER TABLE stocks ADD COLUMN IF NOT EXISTS min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0;

      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='stocks' AND column_name='quantity_available'
        ) THEN
          UPDATE stocks
          SET quantity = COALESCE(quantity, quantity_available, 0)
          WHERE quantity IS NULL OR quantity = 0;
        END IF;
      END $$;

      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='stocks' AND column_name='stock_min'
        ) THEN
          UPDATE stocks
          SET min_quantity = COALESCE(min_quantity, stock_min, 0)
          WHERE min_quantity IS NULL OR min_quantity = 0;
        END IF;
      END $$;
    `);

    if (await tableExists(client, 'lots')) {
      await client.query(`
        UPDATE stocks s
        SET product_id = COALESCE(s.product_id, l.article_id)
        FROM lots l
        WHERE s.lot_id = l.lot_id AND s.product_id IS NULL;
      `);
    }

    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='stocks' AND column_name='product_id'
        )
          AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname='fk_stocks_product_id' AND conrelid='stocks'::regclass
          ) THEN
            ALTER TABLE stocks ADD CONSTRAINT fk_stocks_product_id
            FOREIGN KEY (product_id) REFERENCES products(product_id) NOT VALID;
        END IF;
      END $$;
    `);
  }

  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'stocks_tenant_site_product_unique'
          AND conrelid = 'stocks'::regclass
      )
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='stocks' AND column_name='product_id'
        ) THEN
        IF NOT EXISTS (
          SELECT 1
          FROM stocks
          GROUP BY tenant_id, site_id, product_id
          HAVING COUNT(*) > 1
        ) THEN
          ALTER TABLE stocks
            ADD CONSTRAINT stocks_tenant_site_product_unique
            UNIQUE (tenant_id, site_id, product_id);
        END IF;
      END IF;
    END $$;
  `);

  if (await tableExists(client, 'cash_sessions')) {
    await client.query(`
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS opened_by UUID;
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS closed_by UUID;
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS opening_amount NUMERIC(14,2) NOT NULL DEFAULT 0;
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS closing_amount NUMERIC(14,2);
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS expected_amount NUMERIC(14,2);
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS difference_amount NUMERIC(14,2);
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS opened_at TIMESTAMP;
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP;
      ALTER TABLE cash_sessions ADD COLUMN IF NOT EXISTS notes TEXT;

      UPDATE cash_sessions
      SET opened_by = COALESCE(opened_by, user_id),
          closed_by = COALESCE(closed_by, validated_by),
          opening_amount = COALESCE(opening_amount, opening_balance),
          closing_amount = COALESCE(closing_amount, closing_balance),
          expected_amount = COALESCE(expected_amount, expected_closing_balance)
      WHERE 1=1;

      UPDATE cash_sessions
      SET opened_at = COALESCE(opened_at, CAST(opened_at AS TIMESTAMP)),
          closed_at = COALESCE(closed_at, CAST(closed_at AS TIMESTAMP))
      WHERE opened_at IS NULL OR closed_at IS NULL;

      CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site ON cash_sessions(tenant_id, site_id);
      CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site_opened ON cash_sessions(tenant_id, site_id, opened_at);
    `);

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname='chk_cash_sessions_status'
            AND conrelid='cash_sessions'::regclass
        ) THEN
          ALTER TABLE cash_sessions ADD CONSTRAINT chk_cash_sessions_status
          CHECK (status IN ('OPEN', 'CLOSED'));
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_indexes WHERE indexname = 'ux_cash_sessions_one_open_user_site'
        ) THEN
          CREATE UNIQUE INDEX ux_cash_sessions_one_open_user_site
          ON cash_sessions(tenant_id, site_id, opened_by)
          WHERE status = 'OPEN';
        END IF;
      END $$;
    `);
  }

  if (await tableExists(client, 'cash_movements')) {
    await client.query(`
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS site_id UUID;
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS sale_id UUID;
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS reason TEXT;
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS category VARCHAR(100);
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS created_by UUID;
      ALTER TABLE cash_movements ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

      UPDATE cash_movements cm
      SET reason = COALESCE(cm.reason, cm.description),
          category = COALESCE(cm.category, cm.reference_type),
          created_by = COALESCE(cm.created_by, cm.created_by)
      FROM cash_sessions cs
      WHERE cm.cash_session_id = cs.cash_session_id
        AND cm.site_id IS NULL
        AND cs.site_id IS NOT NULL;

      CREATE INDEX IF NOT EXISTS idx_cash_movements_session ON cash_movements(tenant_id, site_id, cash_session_id);
      CREATE INDEX IF NOT EXISTS idx_cash_movements_sale ON cash_movements(tenant_id, sale_id);
      CREATE INDEX IF NOT EXISTS idx_cash_movements_tenant_site_type_created ON cash_movements(tenant_id, site_id, movement_type, created_at);
    `);

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname='chk_cash_movement_type'
            AND conrelid='cash_movements'::regclass
        ) THEN
          ALTER TABLE cash_movements ADD CONSTRAINT chk_cash_movement_type
          CHECK (movement_type IN ('SALE_PAYMENT','EXPENSE_OUT','CASH_IN','CASH_OUT','ADJUSTMENT')) NOT VALID;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname='chk_cash_movement_amount'
            AND conrelid='cash_movements'::regclass
        ) THEN
          ALTER TABLE cash_movements ADD CONSTRAINT chk_cash_movement_amount
          CHECK (amount >= 0) NOT VALID;
        END IF;
      END $$;
    `);
  }
}

async function applyMigration(client, migrationName) {
  const fullPath = path.join(root, migrationName);
  const sql = fs.readFileSync(fullPath, 'utf8');
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await markApplied(client, migrationName);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function runSchemaInitial(client) {
  const coreCompatible = await isBarSchemaCompatible(client);
  if (coreCompatible) {
    console.log('skip: database/schema.sql (schema_initial deja compatible, enregistrement)');
    await markApplied(client, 'database/schema.sql');
    return;
  }

  const legacyShape = await hasAnyTables(client, [
    'articles',
    'lots',
    'purchase_items',
    'sale_items',
    'stock_movements',
  ]);

  if (legacyShape) {
    console.log('apply: database/schema.sql (compatibilite legacy)');
    await client.query('BEGIN');
    try {
      await runCompatibilityBridge(client);
      await markApplied(client, 'database/schema.sql');
      await client.query('COMMIT');
      console.log('ok: database/schema.sql');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
    return;
  }

  console.log('apply: database/schema.sql (bootstrap neuf)');
  await applyMigration(client, 'database/schema.sql');
}

async function main() {
  const config = databaseConfig();
  if (!config.connectionString) {
    throw new Error('DATABASE_URL manquante');
  }

  const client = new Client(config);
  try {
    await client.connect();
    await ensureSchemaMigrationsTable(client);
    const legacyShapeDetected = await hasAnyTables(client, [
      'articles',
      'lots',
      'purchase_items',
      'sale_items',
      'stock_movements',
      'cash_sessions',
      'cash_movements',
    ]);

    for (const migration of migrations) {
      const alreadyApplied = await isApplied(client, migration.name);
      if (alreadyApplied) {
        console.log(`skip: ${migration.name}`);
        continue;
      }

      if (migration.name === 'database/schema.sql') {
        await runSchemaInitial(client);
        continue;
      }

      if (legacyShapeDetected && ['database/migrations/002_purchases_stock.sql', 'database/migrations/003_pos_sales.sql', 'database/migrations/004_cash_sessions.sql'].includes(migration.name)) {
        await runCompatibilityBridge(client);
      }

      console.log(`apply: ${migration.name} (${migration.description ?? 'migration'})`);
      await applyMigration(client, migration.name);
      console.log(`ok: ${migration.name}`);
    }

    const applied = await client.query('SELECT migration_name FROM schema_migrations ORDER BY applied_at, id');
    console.log('Migrations appliquees:');
    for (const row of applied.rows) {
      console.log(`- ${row.migration_name}`);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

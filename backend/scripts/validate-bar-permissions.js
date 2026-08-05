const { Client } = require('pg');
const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const TENANT_CODE = 'BAR_DEMO';
const ADMIN_ROLE = 'ADMIN';

const REQUIRED_PERMISSIONS = [
  'audit.read',
  'categories.read',
  'categories.create',
  'categories.update',
  'categories.delete',
  'cash.read',
  'cash.open',
  'cash.close',
  'cash.movements.read',
  'cash.expense.create',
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
  'products.read',
  'products.create',
  'products.update',
  'products.delete',
  'purchases.read',
  'purchases.create',
  'purchases.update',
  'purchases.delete',
  'purchases.validate',
  'purchases.cancel',
  'roles.read',
  'roles.create',
  'roles.update',
  'roles.delete',
  'roles.assign_permissions',
  'sales.read',
  'sales.summary.read',
  'reports.sales.read',
  'reports.cash.read',
  'reports.stock.read',
  'reports.margins.read',
  'settings.read',
  'settings.update',
  'sites.read',
  'sites.create',
  'sites.update',
  'sites.delete',
  'stock.read',
  'stock.movements.read',
  'stock.manual_in',
  'stock.manual_out',
  'stock.adjust',
  'suppliers.read',
  'suppliers.create',
  'suppliers.update',
  'suppliers.delete',
  'tenants.read',
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
];

async function run() {
  const client = new Client(databaseConfig());
  await client.connect();

  try {
    const tenant = await client.query(
      'SELECT tenant_id FROM tenants WHERE tenant_code = $1 LIMIT 1',
      [TENANT_CODE],
    );
    if (!tenant.rows[0]?.tenant_id) {
      console.error(`Tenant ${TENANT_CODE} non trouve.`);
      process.exitCode = 1;
      return;
    }

    const role = await client.query(
      'SELECT role_id FROM roles WHERE tenant_id = $1 AND role_name = $2 LIMIT 1',
      [tenant.rows[0].tenant_id, ADMIN_ROLE],
    );
    if (!role.rows[0]?.role_id) {
      console.error(`Role ADMIN introuvable pour ${TENANT_CODE}.`);
      process.exitCode = 1;
      return;
    }

    const rows = await client.query(
      `SELECT p.permission_code
       FROM role_permissions rp
       JOIN permissions p ON p.permission_id = rp.permission_id
       WHERE rp.role_id = $1`,
      [role.rows[0].role_id],
    );

    const existing = new Set(rows.rows.map((row) => row.permission_code));
    const missing = REQUIRED_PERMISSIONS.filter((permission) => !existing.has(permission)).sort();

    console.log(`Role ADMIN BAR: ${role.rows[0].role_id}`);
    console.log(`Permissions ADMIN total: ${existing.size}`);
    console.log(`Permissions BAR requises: ${REQUIRED_PERMISSIONS.length}`);

    if (missing.length > 0) {
      console.error('Permissions BAR ADMIN manquantes:');
      for (const permission of missing) {
        console.error(`- ${permission}`);
      }
      console.error(`validate:bar-permissions failed: ${missing.length} permission(s) manquante(s).`);
      process.exitCode = 1;
      return;
    }

    console.log('SUCCESS - toutes les permissions BAR ADMIN sont presentes.');
  } finally {
    try {
      await client.end();
    } catch {}
  }
}

run().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});


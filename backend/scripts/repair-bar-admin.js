const bcrypt = require('bcryptjs');
const { Client } = require('pg');

const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const TENANT_CODE = 'BAR_DEMO';
const TENANT_NAME = 'Bar Demo';
const TENANT_TYPE = 'PHARMACY';
const TENANT_LEGAL_NAME = 'Bar Demo SARL';
const TENANT_PHONE = '+243000000000';
const TENANT_EMAIL = 'contact@bar.local';
const TENANT_COUNTRY = 'RDC';

const SITE_CODE = 'BAR-DEMO-01';
const SITE_NAME = 'Bar Demo Principal';
const SITE_TYPE = 'PHARMACY';
const SITE_ADDRESS = 'Lubumbashi';
const SITE_PHONE = '+243000000001';

const ADMIN_EMAIL = 'admin@bar.local';
const ADMIN_USERNAME = 'admin';
const ADMIN_FULL_NAME = 'Admin Bar Demo';
const ADMIN_PHONE = '+243000000002';
const ADMIN_PASSWORD = 'admin123';

async function run() {
  const client = new Client(databaseConfig());
  await client.connect();

  try {
    await client.query('BEGIN');

    const tenantId = await ensureTenant(client);
    const siteId = await ensureSite(client, tenantId);
    const adminRoleId = await ensureAdminRole(client, tenantId);
    await ensureAdminPermissions(client, adminRoleId);
    await upsertAdminUser(client, tenantId, siteId, adminRoleId);

    await client.query('COMMIT');
    console.log('Utilisateur admin BAR r\u00e9par\u00e9 avec succ\u00e8s.');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {}

    throw error;
  } finally {
    try {
      await client.end();
    } catch {}
  }
}

async function ensureTenant(client) {
  const existing = await client.query(
    `SELECT tenant_id
     FROM tenants
     WHERE tenant_code = $1`,
    [TENANT_CODE],
  );

  if (existing.rows[0]?.tenant_id) {
    const tenantId = existing.rows[0].tenant_id;
    await client.query(
      `UPDATE tenants
         SET tenant_name = $2,
             tenant_type = $3,
             legal_name = $4,
             phone = $5,
             email = $6,
             country = $7
       WHERE tenant_id = $1`,
      [tenantId, TENANT_NAME, TENANT_TYPE, TENANT_LEGAL_NAME, TENANT_PHONE, TENANT_EMAIL, TENANT_COUNTRY],
    );
    return tenantId;
  }

  const created = await client.query(
    `INSERT INTO tenants (tenant_code, tenant_name, tenant_type, legal_name, phone, email, country)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING tenant_id`,
    [TENANT_CODE, TENANT_NAME, TENANT_TYPE, TENANT_LEGAL_NAME, TENANT_PHONE, TENANT_EMAIL, TENANT_COUNTRY],
  );

  return created.rows[0].tenant_id;
}

async function ensureSite(client, tenantId) {
  const existing = await client.query(
    `SELECT site_id
     FROM sites
     WHERE tenant_id = $1 AND site_code = $2`,
    [tenantId, SITE_CODE],
  );

  if (existing.rows[0]?.site_id) {
    const siteId = existing.rows[0].site_id;
    await client.query(
      `UPDATE sites
         SET site_name = $2,
             site_type = $3,
             address = $4,
             phone = $5
       WHERE site_id = $1`,
      [siteId, SITE_NAME, SITE_TYPE, SITE_ADDRESS, SITE_PHONE],
    );
    return siteId;
  }

  const created = await client.query(
    `INSERT INTO sites (tenant_id, site_code, site_name, site_type, address, phone)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING site_id`,
    [tenantId, SITE_CODE, SITE_NAME, SITE_TYPE, SITE_ADDRESS, SITE_PHONE],
  );
  return created.rows[0].site_id;
}

async function ensureAdminRole(client, tenantId) {
  const result = await client.query(
    `INSERT INTO roles (tenant_id, role_name, description, is_active)
     VALUES ($1, 'ADMIN', 'Administrateur BAR ERP SAAS', TRUE)
     ON CONFLICT (tenant_id, role_name)
     DO UPDATE SET description = EXCLUDED.description,
                   is_active = EXCLUDED.is_active
     RETURNING role_id`,
    [tenantId],
  );

  return result.rows[0].role_id;
}

async function ensureAdminPermissions(client, adminRoleId) {
  const result = await client.query('SELECT COUNT(*)::int AS total FROM permissions');
  if ((result.rows[0]?.total || 0) === 0) {
    return;
  }

  await client.query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1, p.permission_id
     FROM permissions p
     ON CONFLICT DO NOTHING`,
    [adminRoleId],
  );
}

async function upsertAdminUser(client, tenantId, siteId, roleId) {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);

  const existing = await client.query(
    'SELECT user_id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [ADMIN_EMAIL],
  );

  if (existing.rows[0]?.user_id) {
    await client.query(
      `UPDATE users
         SET tenant_id = $1,
             site_id = $2,
             role_id = $3,
             full_name = $4,
             username = $5,
             phone = $6,
             email = $7,
             is_active = TRUE,
             password_hash = $8
       WHERE user_id = $9`,
      [tenantId, siteId, roleId, ADMIN_FULL_NAME, ADMIN_USERNAME, ADMIN_PHONE, ADMIN_EMAIL, passwordHash, existing.rows[0].user_id],
    );
    return existing.rows[0].user_id;
  }

  const result = await client.query(
    `INSERT INTO users (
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
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
     RETURNING user_id`,
    [tenantId, siteId, roleId, ADMIN_FULL_NAME, ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PHONE, passwordHash],
  );

  return result.rows[0].user_id;
}

run().catch((error) => {
  console.error(error.message || 'Erreur de correction admin BAR');
  process.exitCode = 1;
});

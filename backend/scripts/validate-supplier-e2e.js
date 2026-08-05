const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const baseUrl = process.env.DEMO_API_URL || 'http://127.0.0.1:3000/api/v1';

let token = '';
let createdSupplier = null;
let auth = null;

async function api(path, options = {}) {
  const response = await fetch(baseUrl + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  const text = await response.text();
  let body = null;
  if (text) {
    body = JSON.parse(text);
  }

  if (!response.ok) {
    const message = body?.message || body?.error || text || `HTTP ${response.status}`;
    const error = new Error(`${options.method || 'GET'} ${path}: ${message}`);
    error.status = response.status;
    error.body = body;
    throw error;
  }

  return body;
}

async function login() {
  const response = await api('/auth/login', {
    method: 'POST',
    body: {
      email: 'admin@bar.local',
      password: 'admin123',
    },
  });

  token = response.accessToken;
  return response;
}

async function getMe() {
  auth = await api('/auth/me');
  return auth;
}

function unique(prefix) {
  return `${prefix}-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 16)}-${Math.floor(Math.random() * 1e4)
    .toString()
    .padStart(4, '0')}`;
}

async function createSupplier() {
  const uniqueKey = unique('SUPPLIER');
  createdSupplier = await api('/suppliers', {
    method: 'POST',
    body: {
      name: `${uniqueKey} Demo`,
      phone: '+243000000000',
      email: `${uniqueKey.toLowerCase()}@example.local`,
      address: 'Kinshasa',
      contactPerson: 'Contact E2E',
      isActive: true,
    },
  });
  return createdSupplier;
}

async function readSupplier() {
  return api(`/suppliers/${createdSupplier.supplierId}`);
}

async function updateSupplier() {
  return api(`/suppliers/${createdSupplier.supplierId}`, {
    method: 'PATCH',
    body: {
      name: `${createdSupplier.name} - updated`,
      address: 'Kinshasa centre',
      isActive: true,
    },
  });
}

async function disableSupplier() {
  return api(`/suppliers/${createdSupplier.supplierId}`, {
    method: 'DELETE',
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    databaseConfig();
  }

  console.log('[1/5] Connexion admin');
  await login();

  console.log('[2/5] Auth me');
  await getMe();

  console.log('[3/5] Creation fournisseur');
  await createSupplier();

  console.log('[4/5] Lecture fournisseur');
  const read = await readSupplier();
  if (read.supplierId !== createdSupplier.supplierId) {
    throw new Error('Supplier read mismatch');
  }

  console.log('[5/5] Update puis desactivation');
  await updateSupplier();
  const disabled = await disableSupplier();

  if (!disabled.isActive) {
    console.log('Resultat: SUCCESS - supplier create/read/update/delete OK');
    process.exitCode = 0;
    return;
  }

  throw new Error('Supplier disable failed');
}

main().catch((error) => {
  console.error(error.message);
  if (error.body) {
    console.error(error.body);
  }
  process.exitCode = 1;
});

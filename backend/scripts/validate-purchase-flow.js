const { Client } = require('pg');
const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const baseUrl = process.env.DEMO_API_URL || 'http://127.0.0.1:3000/api/v1';
const prefix = `PUR-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${Math.random()
  .toString(36)
  .slice(2, 6)
  .toUpperCase()}`;

const client = new Client(databaseConfig());
let token = '';
let context = {};

function unwrap(body) {
  return body && Object.prototype.hasOwnProperty.call(body, 'data') ? body.data : body;
}

function maskJwt(value) {
  if (!value || typeof value !== 'string' || value.split('.').length !== 3) {
    return 'JWT recu et valide.';
  }
  return `${value.split('.')[0]}.***.***`;
}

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
    body = unwrap(JSON.parse(text));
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

async function runStep(name, fn) {
  try {
    const details = await fn();
    console.log(`[OK] ${name}`);
    return details;
  } catch (error) {
    console.error(`[FAIL] ${name}`);
    console.error(`status=${error.status || 'N/A'} message=${error.message}`);
    if (error.body) {
      console.error(`body=${JSON.stringify(error.body)}`);
    }
    throw error;
  }
}

async function login() {
  const loginResponse = await api('/auth/login', {
    method: 'POST',
    body: { email: 'admin@bar.local', password: 'admin123' },
  });
  token = loginResponse.accessToken;
  console.log('JWT recu et valide.');
  return { jwt: maskJwt(token) };
}

async function readMe() {
  const me = await api('/auth/me');
  context.user = me;
  return { userId: me.userId, tenantId: me.tenantId, siteId: me.siteId, role: me.role };
}

async function createCategory() {
  const category = await api('/categories', {
    method: 'POST',
    body: {
      name: `${prefix}-CATEG`,
      description: 'Categorie demo achat',
      isActive: true,
    },
  });
  context.category = category;
  return category.categoryId || true;
}

async function createSupplier() {
  const supplier = await api('/suppliers', {
    method: 'POST',
    body: {
      name: `${prefix}-SUP`,
      phone: '+243810000900',
      email: `${prefix.toLowerCase()}@supplier.bar.local`,
      address: 'Kinshasa',
      contactPerson: 'Contact achat',
      isActive: true,
    },
  });
  context.supplier = supplier;
  return supplier.supplierId || true;
}

async function createProduct() {
  const product = await api('/products', {
    method: 'POST',
    body: {
      categoryId: context.category.categoryId,
      name: `${prefix}-PROD`,
      sku: `${prefix}-SKU`,
      barcode: `${prefix}-BC`,
      purchasePrice: 1000,
      salePrice: 1500,
      minStock: 2,
      unit: 'piece',
      isActive: true,
    },
  });
  context.product = product;
  return product.productId || true;
}

async function createPurchaseDraft() {
  const purchase = await api('/purchases', {
    method: 'POST',
    body: {
      supplierId: context.supplier.supplierId,
      reference: `${prefix}-PO`,
      notes: 'Validation achat cible',
    },
  });
  context.purchase = purchase;
  console.log(`Achat cree: ${purchase.purchaseId}`);
  return purchase.purchaseId;
}

async function addPurchaseItem() {
  const line = await api(`/purchases/${context.purchase.purchaseId}/items`, {
    method: 'POST',
    body: {
      productId: context.product.productId,
      quantity: 12,
      unitCost: 1000,
    },
  });
  context.purchaseItem = line;
  return line.purchaseItemId || true;
}

async function validatePurchase() {
  const purchase = await api(`/purchases/${context.purchase.purchaseId}/validate`, {
    method: 'POST',
  });
  context.purchase = purchase;
  return purchase.purchaseId || true;
}

async function readStock() {
  const rows = await api('/stock');
  return rows.find((row) => row.productId === context.product.productId) || null;
}

async function readMovements() {
  const result = await client.query(
    `
    SELECT movement_id, movement_type, quantity, reference_type, reference_id
    FROM stock_movements
    WHERE tenant_id=$1 AND reference_id=$2
    ORDER BY created_at DESC
    `,
    [context.user.tenantId, context.purchase.purchaseId],
  );
  return result.rows;
}

async function verifyPurchaseIn() {
  const rows = await readMovements();
  return rows.some((row) => row.movement_type === 'PURCHASE_IN');
}

(async () => {
  const config = databaseConfig();
  if (!config.connectionString) {
    throw new Error('DATABASE_URL manquante');
  }

  await client.connect();
  try {
    await runStep('1. Connexion admin', login);
    await runStep('2. Lecture /auth/me', readMe);
    await runStep('3. Creation categorie', createCategory);
    await runStep('4. Creation fournisseur', createSupplier);
    await runStep('5. Creation produit', createProduct);
    await runStep('6. Creation achat DRAFT', createPurchaseDraft);
    await runStep('7. Ajout ligne achat', addPurchaseItem);
    await runStep('8. Validation achat', validatePurchase);
    await runStep('9. Lecture stock', readStock);
    const movements = await runStep('10. Lecture mouvements stock', readMovements);
    const ok = movements.some((row) => row.movement_type === 'PURCHASE_IN');
    console.log(JSON.stringify({
      ok,
      purchaseId: context.purchase?.purchaseId,
      runPrefix: prefix,
    }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({
      ok: false,
      step: error.message,
      status: error.status || null,
      purchaseId: context.purchase?.purchaseId || null,
    }, null, 2));
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
})();

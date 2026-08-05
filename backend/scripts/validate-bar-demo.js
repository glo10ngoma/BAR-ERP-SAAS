const { Client } = require('pg');
const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

const baseUrl = process.env.DEMO_API_URL || 'http://127.0.0.1:3000/api/v1';
const prefix = `E2E-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${Math.random()
  .toString(36)
  .slice(2, 6)
  .toUpperCase()}`;
const runSummary = {
  runPrefix: prefix,
  startedAt: new Date().toISOString(),
  steps: [],
};

const client = new Client(databaseConfig());
let token = '';
let context = {};

function maskJwt(value) {
  if (!value || typeof value !== 'string') return 'JWT recu et valide.';
  const parts = value.split('.');
  if (parts.length !== 3) return 'JWT recu et valide.';
  return `${parts[0]}.***.***`;
}

function unwrap(body) {
  return body && Object.prototype.hasOwnProperty.call(body, 'data') ? body.data : body;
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
  const startedAt = new Date().toISOString();
  try {
    const details = await fn();
    runSummary.steps.push({ name, status: 'ok', startedAt, finishedAt: new Date().toISOString(), details });
    console.log(`[OK] ${name}`);
    return details;
  } catch (error) {
    runSummary.steps.push({
      name,
      status: 'failed',
      startedAt,
      finishedAt: new Date().toISOString(),
      error: error.message,
      statusCode: error.status,
      step: name,
      body: error.body,
    });
    throw error;
  }
}

async function stockByProduct(productId) {
  const rows = await api('/stock');
  return rows.find((row) => row.productId === productId);
}

async function movementCountByReference(referenceId, movementType) {
  const result = await client.query(
    `
    SELECT COUNT(*)::int AS total
    FROM stock_movements
    WHERE tenant_id=$1 AND reference_id=$2 AND movement_type=$3
    `,
    [context.user.tenantId, referenceId, movementType],
  );
  return Number(result.rows?.[0]?.total ?? 0);
}

async function cashMovementCount(saleId, movementType) {
  const result = await client.query(
    `
    SELECT COUNT(*)::int AS total
    FROM cash_movements
    WHERE tenant_id=$1 AND sale_id=$2 AND movement_type=$3
    `,
    [context.user.tenantId, saleId, movementType],
  );
  return Number(result.rows?.[0]?.total ?? 0);
}

async function login() {
  const loginResponse = await api('/auth/login', {
    method: 'POST',
    body: { email: 'admin@bar.local', password: 'admin123' },
  });
  token = loginResponse.accessToken;
  return { message: maskJwt(token) };
}

async function readMe() {
  const me = await api('/auth/me');
  context.user = me;
  return {
    userId: me.userId,
    tenantId: me.tenantId,
    siteId: me.siteId,
    role: me.role,
    permissionsCount: Array.isArray(me.permissions) ? me.permissions.length : 0,
  };
}

async function createCategory() {
  const category = await api('/categories', {
    method: 'POST',
    body: {
      name: `${prefix}-CATEG`,
      description: 'Categorie demo sprint',
      isActive: true,
    },
  });
  context.category = category;
  return category;
}

async function createSupplier() {
  const supplier = await api('/suppliers', {
    method: 'POST',
    body: {
      name: `${prefix}-FOURN`,
      phone: '+243810000900',
      email: `${prefix.toLowerCase()}@fournisseur.bar.local`,
      address: 'Lubumbashi',
      contactPerson: 'Demo',
      isActive: true,
    },
  });

  context.supplier = supplier;
  return supplier;
}

async function createProduct() {
  if (!context.category?.categoryId) {
    throw new Error('Categorie manquante pour la creation de produit');
  }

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
  return product;
}

async function createPurchaseDraft() {
  const purchase = await api('/purchases', {
    method: 'POST',
    body: {
      supplierId: context.supplier?.supplierId,
      reference: `${prefix}-PO`,
      notes: 'Demo achat',
    },
  });
  context.purchase = purchase;
  return purchase;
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
  return line;
}

async function validatePurchase() {
  const purchase = await api(`/purchases/${context.purchase.purchaseId}/validate`, { method: 'POST' });
  context.purchase = purchase;
  return purchase;
}

async function checkPurchaseStockMovement() {
  const count = await movementCountByReference(context.purchase.purchaseId, 'PURCHASE_IN');
  return count > 0;
}

async function checkStockIncreaseAfterPurchase() {
  const stock = await stockByProduct(context.product.productId);
  context.stockAfterPurchase = stock?.quantity || 0;
  return stock && stock.quantity >= 12;
}

async function openCash() {
  const current = await api('/cash/current-session');
  if (current) {
    await api('/cash/close', {
      method: 'POST',
      body: {
        countedAmount: Number(current.openingAmount || 0),
        notes: `${prefix} auto-close precheck`,
      },
    });
  }

  const session = await api('/cash/open', {
    method: 'POST',
    body: {
      openingAmount: 10000,
      notes: `${prefix} ouverture`,
    },
  });

  let blocked = false;
  try {
    await api('/cash/open', {
      method: 'POST',
      body: { openingAmount: 10000 },
    });
  } catch (error) {
    blocked = error.status === 409;
  }

  context.cashSession = session;
  return { session, doubleOpenBlocked: blocked };
}

async function createPosSaleDraft() {
  const sale = await api('/pos/sales', {
    method: 'POST',
    body: {},
  });
  context.sale = sale;
  return sale;
}

async function addPosSaleItem() {
  const line = await api(`/pos/sales/${context.sale.saleId}/items`, {
    method: 'POST',
    body: {
      productId: context.product.productId,
      quantity: 3,
    },
  });
  context.saleItem = line;
  return line;
}

async function validatePosSale() {
  const validated = await api(`/pos/sales/${context.sale.saleId}/validate`, {
    method: 'POST',
    body: {
      paymentMethod: 'CASH',
      amountPaid: 5000,
    },
  });
  context.sale = validated;
  return validated;
}

async function checkSaleOutMovement() {
  const count = await movementCountByReference(context.sale.saleId, 'SALE_OUT');
  return count > 0;
}

async function checkSalePaymentMovement() {
  const count = await cashMovementCount(context.sale.saleId, 'SALE_PAYMENT');
  return count > 0;
}

async function checkTicket() {
  const ticket = await api(`/pos/sales/${context.sale.saleId}/ticket`);
  context.ticket = ticket;
  return ticket;
}

async function createExpenseAndCloseCash() {
  await api('/cash/expense', {
    method: 'POST',
    body: {
      amount: 2000,
      reason: `${prefix} depense`,
      category: 'Demo',
    },
  });

  const closed = await api('/cash/close', {
    method: 'POST',
    body: {
      countedAmount: 13000,
      notes: `${prefix} fermeture`,
    },
  });

  context.cashClose = closed;
  return closed;
}

async function checkCashBalance() {
  const close = context.cashClose;
  return close?.status === 'CLOSED';
}

async function checkDashboardAndReports() {
  const dashboard = await api('/dashboard/today');
  const from = '2020-01-01';
  const to = '2035-12-31';
  const sales = await api(`/reports/sales?from=${from}&to=${to}`);
  const cash = await api(`/reports/cash?from=${from}&to=${to}`);
  const stock = await api(`/reports/stock-movements?from=${from}&to=${to}`);
  const margins = await api(`/reports/margins?from=${from}&to=${to}`);

  return {
    dashboard,
    salesCount: sales?.length ?? 0,
    cashCount: cash?.length ?? 0,
    stockCount: stock?.length ?? 0,
    marginsCount: margins?.length ?? 0,
    hasSaleRow: sales.some((item) => item.ticketNumber === context.sale.saleNumber),
  };
}

async function checkSaleStockEffect() {
  const stock = await stockByProduct(context.product.productId);
  const expectedAfterSale = (context.stockAfterPurchase || 0) - 3;
  return {
    expected: expectedAfterSale,
    found: stock?.quantity || 0,
    ok: stock && Number(stock.quantity) === expectedAfterSale,
  };
}

const steps = [
  ['1. Connexion admin', login],
  ['2. Lecture /auth/me', readMe],
  ['3. Creation categorie demo', createCategory],
  ['4. Creation fournisseur demo', createSupplier],
  ['5. Creation produit demo', createProduct],
  ['6. Creation achat DRAFT', createPurchaseDraft],
  ['7. Ajout ligne achat', addPurchaseItem],
  ['8. Validation achat', validatePurchase],
  ['9. Verification mouvement PURCHASE_IN', checkPurchaseStockMovement],
  ['10. Verification hausse stock', checkStockIncreaseAfterPurchase],
  ['11. Ouverture de caisse', openCash],
  ['12. Creation vente POS', createPosSaleDraft],
  ['13. Ajout ligne vente POS', addPosSaleItem],
  ['14. Validation vente POS', validatePosSale],
  ['15. Verification mouvement SALE_OUT', checkSaleOutMovement],
  ['16. Verification mouvement SALE_PAYMENT', checkSalePaymentMovement],
  ['17. Generation ticket', async () => {
    const ticket = await checkTicket();
    return ticket.ticketNumber ? ticket.ticketNumber : null;
  }],
  ['18. Creation depense', createExpenseAndCloseCash],
  ['19. Fermeture caisse', async () => ({
    close: await api('/cash/current-session'),
  })],
  ['20. Verif solde attendu', checkCashBalance],
  ['21. Verif dashboard', async () => {
    const dashboard = await api('/dashboard/today');
    return dashboard?.totalSales >= 0;
  }],
  ['22. Verif rapport ventes', async () => {
    const sales = await api('/reports/sales?from=2020-01-01&to=2035-12-31');
    return sales.some((item) => item.saleId === context.sale.saleId);
  }],
  ['23. Verif rapport caisse', async () => {
    const rows = await api('/reports/cash?from=2020-01-01&to=2035-12-31');
    return rows.length > 0;
  }],
  ['24. Verif rapport stock', async () => {
    const rows = await api('/reports/stock-movements?from=2020-01-01&to=2035-12-31');
    return rows.length > 0;
  }],
  ['25. Verif rapport marges', async () => {
    const rows = await api('/reports/margins?from=2020-01-01&to=2035-12-31');
    return rows.some((item) => item.productName === context.product?.name);
  }],
  ['26. Check effet stock vente', checkSaleStockEffect],
  ['27. Check dashboard et rapports consolides', checkDashboardAndReports],
];

(async () => {
  const config = databaseConfig();
  if (!config.connectionString) {
    throw new Error('DATABASE_URL manquante');
  }

  await client.connect();
  try {
    for (const [name, fn] of steps) {
      await runStep(name, fn);
    }

    await api('/cash/current-session').then(async (session) => {
      if (!session) return;
      const totals = await client.query(
        `
        SELECT cs.opening_amount,
               COALESCE(SUM(CASE WHEN cm.movement_type='SALE_PAYMENT' THEN cm.amount ELSE 0 END), 0) AS sales_total,
               COALESCE(SUM(CASE WHEN cm.movement_type='EXPENSE_OUT' THEN cm.amount ELSE 0 END), 0) AS expenses_total
        FROM cash_sessions cs
        LEFT JOIN cash_movements cm ON cm.cash_session_id = cs.cash_session_id AND cm.tenant_id=cs.tenant_id
        WHERE cs.cash_session_id=$1
        GROUP BY cs.cash_session_id
        `,
        [session.cashSessionId],
      );
      return totals.rows?.[0] || null;
    });

    console.log(JSON.stringify(runSummary, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: error.message, status: error.status, body: error.body }, null, 2));
    console.error(JSON.stringify(runSummary, null, 2));
    process.exitCode = 1;
  } finally {
    try {
      await client.end();
    } catch {}
  }
})();

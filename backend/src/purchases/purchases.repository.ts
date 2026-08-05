import { Injectable, Logger } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { AddPurchaseItemDto } from './dto/add-purchase-item.dto';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';

type DbClient = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number }> };
type DatabaseError = Error & {
  code?: string;
  detail?: string;
  table?: string;
  column?: string;
  constraint?: string;
  schema?: string;
  routine?: string;
  message?: string;
  stack?: string;
};

@Injectable()
export class PurchasesRepository {
  private readonly logger = new Logger(PurchasesRepository.name);
  private readonly schemaCache = new Map<string, boolean>();

  constructor(private readonly db: DatabaseService) {}

  async findAll(user: AuthUser) {
    const result = await this.db.query(
      `
      SELECT p.purchase_id, p.tenant_id, p.site_id, p.supplier_id, s.name AS supplier_name,
             p.reference, p.status, p.purchase_date, p.total_amount, p.notes,
             p.created_by, p.validated_by, p.validated_at, p.created_at, p.updated_at,
             COUNT(pi.purchase_item_id)::int AS items_count
      FROM purchases p
      LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id AND s.tenant_id = p.tenant_id
      LEFT JOIN purchase_items pi ON pi.purchase_id = p.purchase_id AND pi.tenant_id = p.tenant_id
      WHERE p.tenant_id = $1 AND ($2::uuid IS NULL OR p.site_id = $2::uuid)
      GROUP BY p.purchase_id, s.name
      ORDER BY p.created_at DESC
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return result.rows.map(this.toPurchaseSummary);
  }

  async findOne(user: AuthUser, purchaseId: string) {
    const purchase = await this.findHeader(user, purchaseId);
    if (!purchase) return null;
    const items = await this.db.query(
      `
      SELECT pi.purchase_item_id, pi.tenant_id, pi.purchase_id, pi.product_id, pr.name AS product_name,
             pi.quantity, pi.unit_cost, pi.total_cost, pi.created_at
      FROM purchase_items pi
      JOIN products pr ON pr.product_id = pi.product_id AND pr.tenant_id = pi.tenant_id
      WHERE pi.tenant_id = $1 AND pi.purchase_id = $2
      ORDER BY pi.created_at ASC
      `,
      [user.tenantId, purchaseId],
    );
    return { ...purchase, items: items.rows.map(this.toPurchaseItem) };
  }

  async create(user: AuthUser, dto: CreatePurchaseDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    if (dto.supplierId) await this.assertSupplier(user, dto.supplierId);

    const reference = dto.reference?.trim() || `PO-${Date.now()}`;
    const hasPurchaseNumber = await this.hasColumn('purchases', 'purchase_number');

    const columns = ['tenant_id', 'site_id', 'supplier_id', 'reference', 'status', 'purchase_date', 'notes', 'created_by'];
    const values: unknown[] = [
      user.tenantId,
      user.siteId,
      dto.supplierId ?? null,
      reference,
      'DRAFT',
      dto.purchaseDate ? new Date(dto.purchaseDate) : new Date(),
      dto.notes?.trim() || null,
      user.userId,
    ];

    if (hasPurchaseNumber) {
      columns.push('purchase_number');
      values.push(reference);
    }

    const result = await this.db.query(
      `
      INSERT INTO purchases (${columns.join(', ')})
      VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
      RETURNING purchase_id
      `,
      values,
    );
    return this.findOne(user, result.rows[0].purchase_id);
  }

  async update(user: AuthUser, purchaseId: string, dto: UpdatePurchaseDto) {
    const current = await this.findHeader(user, purchaseId);
    if (!current) return null;
    this.assertDraft(current.status);
    if (dto.supplierId) await this.assertSupplier(user, dto.supplierId);
    await this.db.query(
      `
      UPDATE purchases
      SET supplier_id=$3, reference=$4, purchase_date=$5, notes=$6, updated_at=CURRENT_TIMESTAMP
      WHERE tenant_id=$1 AND purchase_id=$2
      `,
      [
        user.tenantId,
        purchaseId,
        dto.supplierId === undefined ? current.supplierId : dto.supplierId,
        dto.reference === undefined ? current.reference : dto.reference?.trim() || null,
        dto.purchaseDate === undefined ? current.purchaseDate : dto.purchaseDate ? new Date(dto.purchaseDate) : null,
        dto.notes === undefined ? current.notes : dto.notes?.trim() || null,
      ],
    );
    return this.findOne(user, purchaseId);
  }

  async addItem(user: AuthUser, purchaseId: string, dto: AddPurchaseItemDto) {
    const current = await this.findHeader(user, purchaseId);
    if (!current) return null;
    this.assertDraft(current.status);
    await this.assertProduct(user, dto.productId);

    const hasArticleId = await this.hasColumn('purchase_items', 'article_id');
    const hasTenantId = await this.hasColumn('purchase_items', 'tenant_id');
    const hasLotNumber = await this.hasColumn('purchase_items', 'lot_number');
    const hasExpiryDate = await this.hasColumn('purchase_items', 'expiry_date');
    const hasPurchaseUnitPrice = await this.hasColumn('purchase_items', 'purchase_unit_price');
    const hasSellingUnitPrice = await this.hasColumn('purchase_items', 'selling_unit_price');
    const hasLineTotal = await this.hasColumn('purchase_items', 'line_total');

    const columns = ['purchase_id', 'product_id', 'quantity', 'unit_cost', 'total_cost'];
    const values: unknown[] = [purchaseId, dto.productId, dto.quantity, dto.unitCost, dto.quantity * dto.unitCost];

    if (hasTenantId) {
      columns.push('tenant_id');
      values.push(user.tenantId);
    }

    const mappedArticleId = await this.resolveArticleId(user, dto.productId);
    if (hasArticleId && mappedArticleId) {
      columns.push('article_id');
      values.push(mappedArticleId);
    }

    if (hasArticleId && !mappedArticleId) {
      const articleIdNullable = await this.isNullable('purchase_items', 'article_id');
      if (articleIdNullable) {
        columns.push('article_id');
        values.push(null);
      }
    }

    if (hasPurchaseUnitPrice) {
      columns.push('purchase_unit_price');
      values.push(dto.unitCost);
    }

    if (hasSellingUnitPrice) {
      columns.push('selling_unit_price');
      values.push(dto.unitCost);
    }

    if (hasLineTotal) {
      columns.push('line_total');
      values.push(dto.quantity * dto.unitCost);
    }

    if (hasLotNumber) {
      columns.push('lot_number');
      values.push('AUTO');
    }

    if (hasExpiryDate) {
      columns.push('expiry_date');
      values.push(new Date().toISOString().slice(0, 10));
    }

    await this.db.query(
      `
      INSERT INTO purchase_items (${columns.join(', ')})
      VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
      `,
      values,
    );
    await this.recalculateTotal(user.tenantId, purchaseId);
    return this.findOne(user, purchaseId);
  }

  async removeItem(user: AuthUser, purchaseId: string, itemId: string) {
    const current = await this.findHeader(user, purchaseId);
    if (!current) return null;
    this.assertDraft(current.status);
    await this.db.query('DELETE FROM purchase_items WHERE tenant_id=$1 AND purchase_id=$2 AND purchase_item_id=$3', [
      user.tenantId,
      purchaseId,
      itemId,
    ]);
    await this.recalculateTotal(user.tenantId, purchaseId);
    return this.findOne(user, purchaseId);
  }

  async validate(user: AuthUser, purchaseId: string) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const traceId = `PURCHASE-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this.logger.log(`[${traceId}] validate start purchaseId=${purchaseId} tenantId=${user.tenantId} siteId=${user.siteId}`);
    try {
      await this.db.transaction(async (client) => {
      this.logTrace(traceId, '1. lecture achat', 'select purchase header', `
        SELECT purchase_id, status, site_id
        FROM purchases
        WHERE tenant_id=$1 AND purchase_id=$2 AND site_id=$3
        FOR UPDATE
      `, [user.tenantId, purchaseId, user.siteId]);
      const header = await this.executeValidatePurchaseQuery(client, `${traceId}::1. lecture achat`, `
        SELECT purchase_id, status, site_id
        FROM purchases
        WHERE tenant_id=$1 AND purchase_id=$2 AND site_id=$3
        FOR UPDATE
      `, [user.tenantId, purchaseId, user.siteId]);
      const purchase = header.rows[0];
      if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
      this.assertDraft(purchase.status);

      this.logTrace(traceId, '2. lecture lignes achat', 'select purchase items', 'SELECT purchase_item_id, product_id, quantity, unit_cost, total_cost FROM purchase_items WHERE tenant_id=$1 AND purchase_id=$2', [user.tenantId, purchaseId]);
      const items = await this.executeValidatePurchaseQuery(client, `${traceId}::2. lecture lignes achat`, 'SELECT purchase_item_id, product_id, quantity, unit_cost, total_cost FROM purchase_items WHERE tenant_id=$1 AND purchase_id=$2', [user.tenantId, purchaseId]);
      if (!items.rows.length) throw new Error('PURCHASE_HAS_NO_ITEMS');

      const total = items.rows.reduce((sum, item) => sum + Number(item.total_cost), 0);
      this.logger.log(`[${traceId}] total computed total=${total} items=${items.rows.length}`);
      for (const item of items.rows) {
        this.logger.log(`[${traceId}] 4. resolution produit/article/lot productId=${item.product_id}`);
        await this.increaseStock(client, user, item.product_id, Number(item.quantity), Number(item.unit_cost), purchaseId, traceId);
      }

      this.logTrace(traceId, '7. mise a jour achat en VALIDATED', 'update purchase', `
        UPDATE purchases
        SET status='VALIDATED', total_amount=$4, validated_by=$3, validated_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
        WHERE tenant_id=$1 AND purchase_id=$2
      `, [user.tenantId, purchaseId, user.userId, total]);
      await this.executeValidatePurchaseQuery(client, `${traceId}::7. mise a jour achat en VALIDATED`, `
        UPDATE purchases
        SET status='VALIDATED', total_amount=$4, validated_by=$3, validated_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
        WHERE tenant_id=$1 AND purchase_id=$2
      `, [user.tenantId, purchaseId, user.userId, total]);

      this.logger.log(`[${traceId}] 8. audit_logs step=skip_or_handle_in_service`);
      this.logger.log(`[${traceId}] 9. commit pending`);
    });
    } catch (error) {
      this.logger.error(`[${traceId}] 10. rollback`, error as Error);
      throw error;
    }
    this.logger.log(`[${traceId}] validate end purchaseId=${purchaseId}`);
    return this.findOne(user, purchaseId);
  }

  async cancel(user: AuthUser, purchaseId: string) {
    const current = await this.findHeader(user, purchaseId);
    if (!current) return null;
    this.assertDraft(current.status);
    await this.db.query(
      "UPDATE purchases SET status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE tenant_id=$1 AND purchase_id=$2",
      [user.tenantId, purchaseId],
    );
    return this.findOne(user, purchaseId);
  }

  private async increaseStock(client: DbClient, user: AuthUser, productId: string, quantity: number, unitCost: number, purchaseId: string, traceId?: string) {
    this.logger.log(`[${traceId || 'NO-TRACE'}] 5. detection mode stock productId=${productId}`);
    const hasTenantSiteProductConstraint = await this.hasUniqueConstraintOnColumns(
      client,
      'stocks',
      ['tenant_id', 'site_id', 'product_id'],
    );
    this.logger.log(`[${traceId || 'NO-TRACE'}] stock mode product=${hasTenantSiteProductConstraint}`);

    if (hasTenantSiteProductConstraint) {
      this.logTrace(traceId || 'NO-TRACE', '5. insertion/mise a jour stocks', 'insert stock',
        `
        INSERT INTO stocks (tenant_id, site_id, product_id, quantity, min_quantity)
        SELECT $1, $2, $3, $4, COALESCE(p.min_stock, 0)
        FROM products p
        WHERE p.tenant_id=$1 AND p.product_id=$3
        ON CONFLICT (tenant_id, site_id, product_id)
        DO UPDATE SET quantity = stocks.quantity + EXCLUDED.quantity, updated_at=CURRENT_TIMESTAMP
        `,
        [user.tenantId, user.siteId, productId, quantity],
      );
      await this.executeValidatePurchaseQuery(
        client,
        `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
        `
        INSERT INTO stocks (tenant_id, site_id, product_id, quantity, min_quantity)
        SELECT $1, $2, $3, $4, COALESCE(p.min_stock, 0)
        FROM products p
        WHERE p.tenant_id=$1 AND p.product_id=$3
        ON CONFLICT (tenant_id, site_id, product_id)
        DO UPDATE SET quantity = stocks.quantity + EXCLUDED.quantity, updated_at=CURRENT_TIMESTAMP
        `,
        [user.tenantId, user.siteId, productId, quantity],
      );
      await this.recordPurchaseStockMovement(client, user, productId, purchaseId, quantity, unitCost, traceId);
      return;
    }

    const hasStocksLotColumn = await this.hasColumn('stocks', 'lot_id');
    if (!hasStocksLotColumn) {
      const updated = await this.executeValidatePurchaseQuery(
        client,
        `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
        `
        UPDATE stocks
        SET quantity = quantity + $4,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id=$1 AND site_id=$2 AND product_id=$3
        `,
        [user.tenantId, user.siteId, productId, quantity],
      );
      if (!updated.rowCount) {
        await this.executeValidatePurchaseQuery(
          client,
          `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
          `
          INSERT INTO stocks (tenant_id, site_id, product_id, quantity, min_quantity)
          SELECT $1, $2, $3, $4, COALESCE(p.min_stock, 0)
          FROM products p
          WHERE p.tenant_id=$1 AND p.product_id=$3
          `,
          [user.tenantId, user.siteId, productId, quantity],
        );
      }
      await this.recordPurchaseStockMovement(client, user, productId, purchaseId, quantity, unitCost, traceId);
      return;
    }

    const hasSiteLotConstraint = await this.hasUniqueConstraintOnColumns(client, 'stocks', ['site_id', 'lot_id']);
    const hasTenantSiteLotConstraint = await this.hasUniqueConstraintOnColumns(client, 'stocks', ['tenant_id', 'site_id', 'lot_id']);
    const lotConflictTarget = hasTenantSiteLotConstraint ? '(tenant_id, site_id, lot_id)' : '(site_id, lot_id)';
    if (!hasSiteLotConstraint && !hasTenantSiteLotConstraint) {
      const updated = await this.executeValidatePurchaseQuery(
        client,
        `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
        `
        UPDATE stocks
        SET quantity = quantity + $4,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id=$1
          AND site_id=$2
          AND lot_id = (
            SELECT lot_id
            FROM lots
            WHERE article_id = $3
            ORDER BY created_at ASC
            LIMIT 1
          )
        `,
        [user.tenantId, user.siteId, productId, quantity],
      );
      if (!updated.rowCount) {
        const lotId = await this.ensureLegacyStockLot(client, user.tenantId, productId);
        if (!lotId) {
          throw new Error('STOCK_LOT_NOT_FOUND');
        }
        await this.executeValidatePurchaseQuery(
          client,
          `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
          `
          INSERT INTO stocks (tenant_id, site_id, lot_id, product_id, quantity, min_quantity)
          SELECT $1, $2, $3, $4, $5, COALESCE(p.min_stock, 0)
          FROM products p
          WHERE p.tenant_id=$1 AND p.product_id=$4
          `,
          [user.tenantId, user.siteId, lotId, productId, quantity],
        );
      }
      await this.recordPurchaseStockMovement(client, user, productId, purchaseId, quantity, unitCost, traceId);
      return;
    }

    const lotId = await this.ensureLegacyStockLot(client, user.tenantId, productId);
    if (!lotId) {
      throw new Error('STOCK_LOT_NOT_FOUND');
    }

    await this.executeValidatePurchaseQuery(
      client,
      `${traceId || 'NO-TRACE'}::5. insertion/mise a jour stocks`,
      `
      INSERT INTO stocks (tenant_id, site_id, lot_id, product_id, quantity, min_quantity)
      SELECT $1, $2, $3, $4, $5, COALESCE(p.min_stock, 0)
      FROM products p
      WHERE p.tenant_id=$1 AND p.product_id=$4
      ON CONFLICT ${lotConflictTarget}
      DO UPDATE SET
        quantity = stocks.quantity + EXCLUDED.quantity,
        updated_at = CURRENT_TIMESTAMP
      `,
      [user.tenantId, user.siteId, lotId, productId, quantity],
    );
    await this.recordPurchaseStockMovement(client, user, productId, purchaseId, quantity, unitCost, traceId);
  }

  private async executeValidatePurchaseQuery(
    client: DbClient,
    step: string,
    query: string,
    params: unknown[],
  ): Promise<{ rows: any[]; rowCount?: number }> {
    try {
      return await client.query(query, params);
    } catch (error) {
      this.logPostgresValidationError(step, query, params, error);
      throw error;
    }
  }

  private logPostgresValidationError(step: string, query: string, params: unknown[], error: unknown) {
    const dbError = error as DatabaseError;
    this.logger.error(`====== PURCHASE VALIDATION ERROR ====== step=${step}`);
    this.logger.error(dbError);
    if (dbError instanceof Error) {
      this.logger.error(dbError.message);
      this.logger.error(dbError.stack || 'N/A');
    }
    this.logger.error(`PG CODE: ${dbError.code || 'N/A'}`);
    this.logger.error(`PG DETAIL: ${dbError.detail || 'N/A'}`);
    this.logger.error(`PG TABLE: ${dbError.table || 'N/A'}`);
    this.logger.error(`PG COLUMN: ${dbError.column || 'N/A'}`);
    this.logger.error(`PG CONSTRAINT: ${dbError.constraint || 'N/A'}`);
    this.logger.error(`PURCHASE_VALIDATE_QUERY ${query.trim()}`);
    this.logger.error(`PURCHASE_VALIDATE_PARAMS ${JSON.stringify(params)}`);
    if (dbError.stack) {
      this.logger.error(`PURCHASE_VALIDATE_STACK ${dbError.stack}`);
    }
  }

  private logTrace(traceId: string, step: string, label: string, query: string, params: unknown[]) {
    this.logger.log(`[${traceId}] ${step} label=${label}`);
    this.logger.log(`[${traceId}] SQL ${query.trim()}`);
    this.logger.log(`[${traceId}] PARAMS ${this.maskParams(params)}`);
  }

  private maskParams(params: unknown[]) {
    return JSON.stringify(
      params.map((value) => {
        if (typeof value === 'string' && value.length > 24) {
          return `${value.slice(0, 8)}***${value.slice(-4)}`;
        }
        return value;
      }),
    );
  }

  private async recordPurchaseStockMovement(
    client: DbClient,
    user: AuthUser,
    productId: string,
    purchaseId: string,
    quantity: number,
    unitCost: number,
    traceId?: string,
  ) {
    const columns = ['tenant_id', 'site_id', 'movement_type', 'quantity', 'unit_cost', 'reference_type', 'reference_id', 'notes', 'created_by'];
    const values: unknown[] = [user.tenantId, user.siteId, 'PURCHASE_IN', quantity, unitCost, 'PURCHASE', purchaseId, 'Validation achat', user.userId];

    if (await this.hasColumn('stock_movements', 'product_id')) {
      columns.push('product_id');
      values.push(productId);
    }

    if (await this.hasColumn('stock_movements', 'article_id')) {
      const article = await this.resolveArticleId(user, productId);
      columns.push('article_id');
      values.push(article ?? null);
    }

    if (await this.hasColumn('stock_movements', 'lot_id')) {
      const lot = await this.ensureLegacyStockLot(client, user.tenantId, productId);
      columns.push('lot_id');
      values.push(lot ?? null);
    }

    this.logTrace(traceId || 'NO-TRACE', '6. insertion stock_movements', 'insert stock_movements', `
      INSERT INTO stock_movements (${columns.join(', ')})
      VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
      `, values);
    await this.executeValidatePurchaseQuery(
      client,
      `${traceId || 'NO-TRACE'}::6. insertion stock_movements`,
      `
      INSERT INTO stock_movements (${columns.join(', ')})
      VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
      `,
      values,
    );
  }

  private async recalculateTotal(tenantId: string, purchaseId: string) {
    await this.db.query(
      `
      UPDATE purchases p
      SET total_amount = COALESCE((SELECT SUM(total_cost) FROM purchase_items WHERE tenant_id=$1 AND purchase_id=$2), 0),
          updated_at = CURRENT_TIMESTAMP
      WHERE p.tenant_id=$1 AND p.purchase_id=$2
      `,
      [tenantId, purchaseId],
    );
  }

  private async findHeader(user: AuthUser, purchaseId: string) {
    const result = await this.db.query(
      `
      SELECT p.purchase_id, p.tenant_id, p.site_id, p.supplier_id, s.name AS supplier_name,
             p.reference, p.status, p.purchase_date, p.total_amount, p.notes,
             p.created_by, p.validated_by, p.validated_at, p.created_at, p.updated_at
      FROM purchases p
      LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id AND s.tenant_id = p.tenant_id
      WHERE p.tenant_id=$1 AND p.purchase_id=$2 AND ($3::uuid IS NULL OR p.site_id=$3::uuid)
      LIMIT 1
      `,
      [user.tenantId, purchaseId, user.siteId ?? null],
    );
    return result.rows[0] ? this.toPurchase(result.rows[0]) : null;
  }

  private async assertSupplier(user: AuthUser, supplierId: string) {
    const result = await this.db.query('SELECT 1 FROM suppliers WHERE tenant_id=$1 AND supplier_id=$2 AND is_active=true', [user.tenantId, supplierId]);
    if (!result.rows[0]) throw new Error('SUPPLIER_NOT_IN_TENANT');
  }

  private async assertProduct(user: AuthUser, productId: string) {
    const result = await this.db.query('SELECT 1 FROM products WHERE tenant_id=$1 AND product_id=$2 AND is_active=true', [user.tenantId, productId]);
    if (!result.rows[0]) throw new Error('PRODUCT_NOT_IN_TENANT');
  }

  private assertDraft(status: string) {
    if (status !== 'DRAFT') throw new Error('PURCHASE_NOT_DRAFT');
  }

  private async hasColumn(tableName: string, columnName: string) {
    const key = `${tableName}.${columnName}`;
    if (this.schemaCache.has(key)) {
      return this.schemaCache.get(key) ?? false;
    }

    const result = await this.db.query(
      `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = $1
          AND column_name = $2
      ) AS exists
      `,
      [tableName, columnName],
    );

    const exists = Boolean(result.rows[0]?.exists);
    this.schemaCache.set(key, exists);
    return exists;
  }

  private async resolveArticleId(user: AuthUser, productId: string) {
    if (!(await this.hasColumn('articles', 'tenant_id') && await this.hasColumn('articles', 'article_id')) ) {
      return null;
    }

    const directMatch = await this.db.query('SELECT article_id FROM articles WHERE tenant_id=$1 AND article_id=$2 LIMIT 1', [user.tenantId, productId]);
    if (directMatch.rows[0]?.article_id) {
      return directMatch.rows[0].article_id as string;
    }

    if (!(await this.hasColumn('articles', 'tenant_id') && await this.hasColumn('articles', 'barcode') && await this.hasColumn('articles', 'commercial_name'))) {
      return null;
    }

    const product = await this.db.query(
      'SELECT name, barcode FROM products WHERE tenant_id=$1 AND product_id=$2',
      [user.tenantId, productId],
    );
    if (!product.rows[0]) return null;

    const productName = product.rows[0].name as string;
    const productBarcode = product.rows[0].barcode as string | null;

    if (productBarcode) {
      const byBarcode = await this.db.query(
        'SELECT article_id FROM articles WHERE tenant_id=$1 AND barcode=$2 LIMIT 1',
        [user.tenantId, productBarcode],
      );
      if (byBarcode.rows[0]?.article_id) {
        return byBarcode.rows[0].article_id as string;
      }
    }

    const byName = await this.db.query(
      'SELECT article_id FROM articles WHERE tenant_id=$1 AND lower(commercial_name)=lower($2) LIMIT 1',
      [user.tenantId, productName],
    );
    return byName.rows[0]?.article_id ?? null;
  }

  private async isNullable(tableName: string, columnName: string) {
    const key = `${tableName}.${columnName}.nullable`;
    const result = await this.db.query(
      `
      SELECT is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
        AND column_name = $2
      LIMIT 1
      `,
      [tableName, columnName],
    );
    return (result.rows[0]?.is_nullable ?? 'NO') === 'YES';
  }

  private async ensureLegacyStockLot(client: DbClient, tenantId: string, productId: string): Promise<string | null> {
    const product = await client.query(
      `SELECT purchase_price, sale_price FROM products WHERE tenant_id=$1 AND product_id=$2 LIMIT 1`,
      [tenantId, productId],
    );
    if (!product.rows[0]) return null;

    const price = product.rows[0];
    const articleContext = await client.query(
      `SELECT COALESCE(
         (SELECT article_id FROM articles WHERE article_id=$2 LIMIT 1),
         (SELECT article_id FROM articles WHERE tenant_id=$1 ORDER BY created_at ASC LIMIT 1),
         (SELECT article_id FROM articles ORDER BY created_at ASC LIMIT 1)
       ) AS article_id`,
      [tenantId, productId],
    );
    const articleId = articleContext.rows[0]?.article_id;
    if (!articleId) return null;

    const lotNumber = `DEFAULT-${productId}`;
    const existingLot = await client.query(
      `SELECT lot_id FROM lots WHERE article_id=$1 AND lot_number=$2 ORDER BY created_at ASC LIMIT 1`,
      [articleId, lotNumber],
    );
    if (existingLot.rows[0]?.lot_id) {
      return existingLot.rows[0].lot_id;
    }

    await client.query(
      `INSERT INTO lots (
        article_id,
        lot_number,
        tenant_id,
        expiry_date,
        is_blocked,
        purchase_price,
        selling_price,
        created_at
      )
      VALUES ($1, $2, $3, CURRENT_DATE + INTERVAL '1 year', false, $4, $5, NOW())
      ON CONFLICT (article_id, lot_number) DO NOTHING`,
      [articleId, lotNumber, tenantId, Number(price.purchase_price ?? 0), Number(price.sale_price ?? price.purchase_price ?? 0)],
    );

    const createdLot = await client.query(
      `SELECT lot_id FROM lots WHERE article_id=$1 AND lot_number=$2 ORDER BY created_at ASC LIMIT 1`,
      [articleId, lotNumber],
    );
    return createdLot.rows[0]?.lot_id ?? null;
  }

  private async hasUniqueConstraintOnColumns(client: DbClient, tableName: string, columns: string[]) {
    const result = await client.query(
      `
      SELECT EXISTS (
        SELECT 1
        FROM pg_class t
        JOIN pg_namespace n ON n.oid = t.relnamespace
        JOIN pg_index i ON i.indrelid = t.oid
        LEFT JOIN LATERAL (
          SELECT array_agg(a.attname::text ORDER BY ck.ord) AS columns
          FROM unnest(i.indkey) WITH ORDINALITY AS ck(attnum, ord)
          JOIN pg_attribute a
            ON a.attrelid = t.oid
           AND a.attnum = ck.attnum
          WHERE ck.attnum > 0
            AND a.attname IS NOT NULL
        ) AS index_columns ON TRUE
        WHERE n.nspname = 'public'
          AND t.relname = $1
          AND i.indisunique
          AND index_columns.columns = $2::text[]
      ) AS exists
      `,
      [tableName, columns],
    );
    return Boolean(result.rows[0]?.exists);
  }

  private toPurchaseSummary = (row: any) => ({ ...this.toPurchase(row), itemsCount: Number(row.items_count ?? 0) });

  private toPurchase(row: any) {
    return {
      purchaseId: row.purchase_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      reference: row.reference,
      status: row.status,
      purchaseDate: row.purchase_date,
      totalAmount: Number(row.total_amount ?? 0),
      notes: row.notes,
      createdBy: row.created_by,
      validatedBy: row.validated_by,
      validatedAt: row.validated_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private toPurchaseItem(row: any) {
    return {
      purchaseItemId: row.purchase_item_id,
      tenantId: row.tenant_id,
      purchaseId: row.purchase_id,
      productId: row.product_id,
      productName: row.product_name,
      quantity: Number(row.quantity),
      unitCost: Number(row.unit_cost),
      totalCost: Number(row.total_cost),
      createdAt: row.created_at,
    };
  }
}



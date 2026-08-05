import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { AddSaleItemDto } from './dto/add-sale-item.dto';
import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleItemDto } from './dto/update-sale-item.dto';
import { ValidateSaleDto } from './dto/validate-sale.dto';
import { appendPosSalesLog } from '../pos/pos-error-log';

type DbClient = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> };

@Injectable()
export class SalesRepository {
  constructor(private readonly db: DatabaseService) {}

  private getPosErrorLogPath() {
    return join(process.cwd(), 'logs', 'pos-sales-error.log');
  }

  private safeValue(value: unknown): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') {
      if (value.length > 120 && value.includes('.')) return '***';
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => this.safeValue(item));
    if (typeof value === 'object') return '[object]';
    return value;
  }

  private writePosErrorLog(entry: Record<string, unknown>) {
    const logPath = this.getPosErrorLogPath();
    const logDir = dirname(logPath);
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }
    writeFileSync(logPath, `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
  }

  private async hasColumn(table: string, column: string) {
    const result = await this.db.query(
      `
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema='public'
        AND table_name=$1
        AND column_name=$2
      LIMIT 1
      `,
      [table, column],
    );
    return result.rows.length > 0;
  }

  private async getSaleActorExpression() {
    const hasCreatedBy = await this.hasColumn('sales', 'created_by');
    const hasUserId = await this.hasColumn('sales', 'user_id');
    if (hasCreatedBy && hasUserId) return 'COALESCE(s.created_by, s.user_id)';
    if (hasCreatedBy) return 's.created_by';
    if (hasUserId) return 's.user_id';
    return 'NULL';
  }

  private logPgError(traceId: string, step: string, error: any, sql?: string, params?: unknown[]) {
    const entry = {
      timestamp: new Date().toISOString(),
      traceId,
      step,
      sqlstate: error?.code ?? null,
      message: error?.message ?? String(error),
      detail: error?.detail ?? null,
      table: error?.table ?? null,
      column: error?.column ?? null,
      constraint: error?.constraint ?? null,
      sql: sql ?? null,
      params: params ? params.map((value) => this.safeValue(value)) : null,
      stack: error instanceof Error ? error.stack : null,
    };
    console.error('====== POS SALE ERROR ======');
    console.error(JSON.stringify(entry, null, 2));
    this.writePosErrorLog(entry);
  }

  async posProducts(user: AuthUser, categoryId?: string) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const result = await this.db.query(
      `
      SELECT p.product_id, p.name, p.sku, p.barcode, p.category_id, c.name AS category_name,
             p.sale_price, p.unit, COALESCE(s.quantity, 0) AS stock_quantity
      FROM products p
      LEFT JOIN product_categories c ON c.category_id=p.category_id AND c.tenant_id=p.tenant_id
      LEFT JOIN stocks s ON s.product_id=p.product_id AND s.tenant_id=p.tenant_id AND s.site_id=$2
      WHERE p.tenant_id=$1 AND p.is_active=true
        AND ($3::uuid IS NULL OR p.category_id=$3::uuid)
      ORDER BY c.name NULLS LAST, p.name ASC
      `,
      [user.tenantId, user.siteId, categoryId ?? null],
    );
    return result.rows.map((row) => ({
      productId: row.product_id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      categoryId: row.category_id,
      categoryName: row.category_name,
      salePrice: Number(row.sale_price),
      unit: row.unit,
      stockQuantity: Number(row.stock_quantity),
    }));
  }

  async findAll(user: AuthUser) {
    const actorExpr = await this.getSaleActorExpression();
    const result = await this.db.query(
      `
      SELECT s.sale_id, s.tenant_id, s.site_id, s.sale_number, s.status, s.total_amount,
             s.paid_amount, s.change_amount, s.payment_method, ${actorExpr} AS created_by, u.full_name AS seller_name,
             s.validated_by, s.validated_at, s.sold_at, s.created_at, s.updated_at
      FROM sales s
      LEFT JOIN users u ON u.user_id=${actorExpr} AND u.tenant_id=s.tenant_id
      WHERE s.tenant_id=$1 AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
      ORDER BY s.created_at DESC
      LIMIT 300
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return result.rows.map(this.toSaleSummary);
  }

  async dailySummary(user: AuthUser) {
    const result = await this.db.query(
      `
      SELECT COUNT(*)::int AS sales_count,
             COALESCE(SUM(total_amount), 0) AS total_amount,
             COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM sales
      WHERE tenant_id=$1
        AND ($2::uuid IS NULL OR site_id=$2::uuid)
        AND status='VALIDATED'
        AND validated_at::date = CURRENT_DATE
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return {
      salesCount: Number(result.rows[0]?.sales_count ?? 0),
      totalAmount: Number(result.rows[0]?.total_amount ?? 0),
      paidAmount: Number(result.rows[0]?.paid_amount ?? 0),
    };
  }

  async findOne(user: AuthUser, saleId: string) {
    const sale = await this.findHeader(user, saleId);
    if (!sale) return null;
    const items = await this.db.query(
      `
      SELECT si.sale_item_id, si.product_id, p.name AS product_name, si.quantity, si.unit_price, si.line_total
      FROM sale_items si
      JOIN products p ON p.product_id=si.product_id AND p.tenant_id=si.tenant_id
      WHERE si.tenant_id=$1 AND si.sale_id=$2
      ORDER BY si.created_at ASC
      `,
      [user.tenantId, saleId],
    );
    return { ...sale, items: items.rows.map(this.toSaleItem) };
  }

  async create(user: AuthUser, dto: CreateSaleDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const traceId = `POS-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE REPOSITORY START', params: ['<tenantId>', '<siteId>', '<notes>', '<userId>'] });
      const saleNumber = await this.nextSaleNumber(user.tenantId);
      appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE NEXT SALE NUMBER OK', params: ['<saleNumber>'] });
      const hasCreatedBy = await this.hasColumn('sales', 'created_by');
      const hasUserId = await this.hasColumn('sales', 'user_id');
      appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE COLUMN CHECK', params: [hasCreatedBy, hasUserId] });
      const columns = ['tenant_id', 'site_id', 'sale_number', 'status', 'notes'];
      const values = ['$1', '$2', '$3', "'DRAFT'", '$4'];
      const params: unknown[] = [user.tenantId, user.siteId, saleNumber, dto.notes?.trim() || null];
      if (hasCreatedBy) {
        columns.push('created_by');
        values.push('$5');
        params.push(user.userId);
      }
      if (hasUserId) {
        columns.push('user_id');
        values.push(hasCreatedBy ? '$5' : '$5');
        if (!hasCreatedBy) params.push(user.userId);
      }
      const sql = `
      INSERT INTO sales (${columns.join(', ')})
      VALUES (${values.join(',')})
      RETURNING sale_id
      `;
      appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE INSERT SQL', sql, params: this.safeValue(params) as unknown[] });
      const result = await this.db.query(sql, params);
      appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE INSERT OK', params: [result.rows[0]?.sale_id ?? null] });
      return this.findOne(user, result.rows[0].sale_id);
    } catch (error) {
      this.logPgError(traceId, 'create sale draft', error, 'CREATE SALE FLOW', [
        user.tenantId,
        user.siteId,
        dto.notes?.trim() || null,
        user.userId,
      ]);
      throw error;
    }
  }

  async addItem(user: AuthUser, saleId: string, dto: AddSaleItemDto) {
    const sale = await this.findHeader(user, saleId);
    if (!sale) return null;
    this.assertDraft(sale.status);
    const product = await this.getProduct(user, dto.productId);
    await this.db.query(
      `
      INSERT INTO sale_items (tenant_id, sale_id, product_id, quantity, unit_price, line_total)
      VALUES ($1,$2,$3,$4,$5,$6)
      `,
      [user.tenantId, saleId, dto.productId, dto.quantity, product.salePrice, dto.quantity * product.salePrice],
    );
    await this.recalculateTotal(user.tenantId, saleId);
    return this.findOne(user, saleId);
  }

  async removeItem(user: AuthUser, saleId: string, itemId: string) {
    const sale = await this.findHeader(user, saleId);
    if (!sale) return null;
    this.assertDraft(sale.status);
    await this.db.query('DELETE FROM sale_items WHERE tenant_id=$1 AND sale_id=$2 AND sale_item_id=$3', [user.tenantId, saleId, itemId]);
    await this.recalculateTotal(user.tenantId, saleId);
    return this.findOne(user, saleId);
  }

  async updateItem(user: AuthUser, saleId: string, itemId: string, dto: UpdateSaleItemDto) {
    const sale = await this.findHeader(user, saleId);
    if (!sale) return null;
    this.assertDraft(sale.status);
    const item = await this.db.query(
      `
      SELECT si.sale_item_id, si.unit_price
      FROM sale_items si
      WHERE si.tenant_id=$1 AND si.sale_id=$2 AND si.sale_item_id=$3
      LIMIT 1
      `,
      [user.tenantId, saleId, itemId],
    );
    if (!item.rows[0]) throw new Error('SALE_ITEM_NOT_FOUND');
    const unitPrice = Number(item.rows[0].unit_price);
    await this.db.query(
      `
      UPDATE sale_items
      SET quantity=$4, line_total=$5
      WHERE tenant_id=$1 AND sale_id=$2 AND sale_item_id=$3
      `,
      [user.tenantId, saleId, itemId, dto.quantity, dto.quantity * unitPrice],
    );
    await this.recalculateTotal(user.tenantId, saleId);
    return this.findOne(user, saleId);
  }

  async validate(user: AuthUser, saleId: string, dto: ValidateSaleDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    await this.db.transaction(async (client) => {
      const header = await client.query(
        'SELECT sale_id, status FROM sales WHERE tenant_id=$1 AND sale_id=$2 AND site_id=$3 FOR UPDATE',
        [user.tenantId, saleId, user.siteId],
      );
      const sale = header.rows[0];
      if (!sale) throw new Error('SALE_NOT_FOUND');
      this.assertDraft(sale.status);
      const cashSession = await client.query(
        `
        SELECT cash_session_id
        FROM cash_sessions
        WHERE tenant_id=$1 AND site_id=$2 AND opened_by=$3 AND status='OPEN'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE
        `,
        [user.tenantId, user.siteId, user.userId],
      );
      const cashSessionId = cashSession.rows[0]?.cash_session_id;
      if (!cashSessionId) throw new Error('CASH_SESSION_NOT_OPEN');
      const items = await client.query(
        `
        SELECT si.product_id, si.quantity, si.unit_price, si.line_total, p.name
        FROM sale_items si
        JOIN products p ON p.product_id=si.product_id AND p.tenant_id=si.tenant_id
        WHERE si.tenant_id=$1 AND si.sale_id=$2
        `,
        [user.tenantId, saleId],
      );
      if (!items.rows.length) throw new Error('SALE_HAS_NO_ITEMS');
      const total = items.rows.reduce((sum, item) => sum + Number(item.line_total), 0);
      if (dto.amountPaid < total) throw new Error('PAYMENT_INSUFFICIENT');
      for (const item of items.rows) {
        await this.decreaseStock(client, user, item.product_id, Number(item.quantity), saleId);
      }
      await client.query(
        `
        UPDATE sales
        SET status='VALIDATED', total_amount=$4, paid_amount=$5, change_amount=$6,
            payment_method=$7, validated_by=$3, validated_at=CURRENT_TIMESTAMP,
            sold_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
        WHERE tenant_id=$1 AND sale_id=$2
        `,
        [user.tenantId, saleId, user.userId, total, dto.amountPaid, dto.amountPaid - total, dto.paymentMethod],
      );
      await client.query(
        `
        INSERT INTO cash_movements (tenant_id, site_id, cash_session_id, sale_id, movement_type, amount, reason, created_by)
        VALUES ($1,$2,$3,$4,'SALE_PAYMENT',$5,'Paiement vente POS',$6)
        `,
        [user.tenantId, user.siteId, cashSessionId, saleId, dto.amountPaid, user.userId],
      );
    });
    return this.findOne(user, saleId);
  }

  async cancel(user: AuthUser, saleId: string) {
    const sale = await this.findHeader(user, saleId);
    if (!sale) return null;
    this.assertDraft(sale.status);
    await this.db.query("UPDATE sales SET status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE tenant_id=$1 AND sale_id=$2", [user.tenantId, saleId]);
    return this.findOne(user, saleId);
  }

  async ticket(user: AuthUser, saleId: string) {
    const sale = await this.findOne(user, saleId);
    if (!sale) return null;
    if (sale.status !== 'VALIDATED') throw new Error('SALE_NOT_VALIDATED');
    const settings = await this.db.query(
      `
      SELECT business_name, address, phone, receipt_footer
      FROM settings
      WHERE tenant_id=$1 AND site_id IS NOT DISTINCT FROM $2::uuid
      LIMIT 1
      `,
      [user.tenantId, sale.siteId],
    );
    const business = settings.rows[0] ?? {};
    return {
      businessName: business.business_name ?? 'BAR ERP SAAS',
      address: business.address ?? null,
      phone: business.phone ?? null,
      ticketNumber: sale.saleNumber,
      dateTime: sale.validatedAt,
      sellerName: sale.sellerName,
      lines: sale.items,
      totalAmount: sale.totalAmount,
      amountPaid: sale.paidAmount,
      changeAmount: sale.changeAmount,
      paymentMethod: sale.paymentMethod,
      receiptFooter: business.receipt_footer ?? null,
    };
  }

  private async decreaseStock(client: DbClient, user: AuthUser, productId: string, quantity: number, saleId: string) {
    const current = await client.query(
      'SELECT quantity FROM stocks WHERE tenant_id=$1 AND site_id=$2 AND product_id=$3 FOR UPDATE',
      [user.tenantId, user.siteId, productId],
    );
    const available = Number(current.rows[0]?.quantity ?? 0);
    if (available < quantity) throw new Error('STOCK_INSUFFICIENT');
    await client.query(
      'UPDATE stocks SET quantity=$4, updated_at=CURRENT_TIMESTAMP WHERE tenant_id=$1 AND site_id=$2 AND product_id=$3',
      [user.tenantId, user.siteId, productId, available - quantity],
    );
    await client.query(
      `
      INSERT INTO stock_movements (tenant_id, site_id, product_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
      VALUES ($1,$2,$3,'SALE_OUT',$4,'SALE',$5,'Validation vente',$6)
      `,
      [user.tenantId, user.siteId, productId, quantity, saleId, user.userId],
    );
  }

  private async getProduct(user: AuthUser, productId: string) {
    const result = await this.db.query(
      'SELECT product_id, sale_price FROM products WHERE tenant_id=$1 AND product_id=$2 AND is_active=true LIMIT 1',
      [user.tenantId, productId],
    );
    if (!result.rows[0]) throw new Error('PRODUCT_NOT_IN_TENANT');
    return { productId: result.rows[0].product_id, salePrice: Number(result.rows[0].sale_price) };
  }

  private async findHeader(user: AuthUser, saleId: string) {
    const createdByExpr = await this.getSaleActorExpression();
    const result = await this.db.query(
      `
      SELECT s.sale_id, s.tenant_id, s.site_id, s.sale_number, s.status, s.total_amount,
             s.paid_amount, s.change_amount, s.payment_method, s.notes, ${createdByExpr} AS created_by,
             u.full_name AS seller_name, s.validated_by, s.validated_at, s.sold_at, s.created_at, s.updated_at
      FROM sales s
      LEFT JOIN users u ON u.user_id=${createdByExpr} AND u.tenant_id=s.tenant_id
      WHERE s.tenant_id=$1 AND s.sale_id=$2 AND ($3::uuid IS NULL OR s.site_id=$3::uuid)
      LIMIT 1
      `,
      [user.tenantId, saleId, user.siteId ?? null],
    );
    return result.rows[0] ? this.toSale(result.rows[0]) : null;
  }

  private async recalculateTotal(tenantId: string, saleId: string) {
    await this.db.query(
      `
      UPDATE sales
      SET total_amount=COALESCE((SELECT SUM(line_total) FROM sale_items WHERE tenant_id=$1 AND sale_id=$2), 0),
          updated_at=CURRENT_TIMESTAMP
      WHERE tenant_id=$1 AND sale_id=$2
      `,
      [tenantId, saleId],
    );
  }

  private async nextSaleNumber(tenantId: string) {
    const result = await this.db.query(
      "SELECT COUNT(*)::int + 1 AS next_number FROM sales WHERE tenant_id=$1 AND created_at::date=CURRENT_DATE",
      [tenantId],
    );
    return `T-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(result.rows[0].next_number).padStart(4, '0')}`;
  }

  private assertDraft(status: string) {
    if (status !== 'DRAFT') throw new Error('SALE_NOT_DRAFT');
  }

  private toSaleSummary = (row: any) => this.toSale(row);

  private toSale(row: any) {
    return {
      saleId: row.sale_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      saleNumber: row.sale_number,
      status: row.status,
      totalAmount: Number(row.total_amount ?? 0),
      paidAmount: Number(row.paid_amount ?? 0),
      changeAmount: Number(row.change_amount ?? 0),
      paymentMethod: row.payment_method,
      notes: row.notes,
      createdBy: row.created_by,
      sellerName: row.seller_name,
      validatedBy: row.validated_by,
      validatedAt: row.validated_at,
      soldAt: row.sold_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private toSaleItem(row: any) {
    return {
      saleItemId: row.sale_item_id,
      productId: row.product_id,
      productName: row.product_name,
      quantity: Number(row.quantity),
      unitPrice: Number(row.unit_price),
      lineTotal: Number(row.line_total),
    };
  }
}

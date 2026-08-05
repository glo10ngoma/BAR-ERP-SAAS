import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ManualStockDto } from './dto/manual-stock.dto';

type DbClient = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> };

@Injectable()
export class StockRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(user: AuthUser, categoryId?: string) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const result = await this.db.query(
      `
      SELECT p.product_id, p.name, p.sku, p.barcode, p.category_id, c.name AS category_name,
             COALESCE(s.quantity, 0) AS quantity,
             COALESCE(s.min_quantity, p.min_stock, 0) AS min_stock,
             p.unit, p.is_active, s.updated_at
      FROM products p
      LEFT JOIN product_categories c ON c.category_id=p.category_id AND c.tenant_id=p.tenant_id
      LEFT JOIN stocks s ON s.product_id=p.product_id AND s.tenant_id=p.tenant_id AND s.site_id=$2
      WHERE p.tenant_id=$1
        AND ($3::uuid IS NULL OR p.category_id=$3::uuid)
      ORDER BY p.name ASC
      `,
      [user.tenantId, user.siteId, categoryId ?? null],
    );
    return result.rows.map(this.toStockItem);
  }

  async low(user: AuthUser) {
    const items = await this.findAll(user);
    return items.filter((item) => item.quantity <= item.minStock);
  }

  async movements(user: AuthUser, productId?: string) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const result = await this.db.query(
      `
      SELECT sm.movement_id, sm.tenant_id, sm.site_id, sm.product_id, p.name AS product_name,
             sm.movement_type, sm.quantity, sm.unit_cost, sm.reference_type, sm.reference_id,
             sm.notes, sm.created_by, sm.created_at
      FROM stock_movements sm
      JOIN products p ON p.product_id=sm.product_id AND p.tenant_id=sm.tenant_id
      WHERE sm.tenant_id=$1 AND sm.site_id=$2
        AND ($3::uuid IS NULL OR sm.product_id=$3::uuid)
      ORDER BY sm.created_at DESC
      LIMIT 300
      `,
      [user.tenantId, user.siteId, productId ?? null],
    );
    return result.rows.map(this.toMovement);
  }

  manualIn(user: AuthUser, dto: ManualStockDto) {
    return this.changeByDelta(user, dto.productId, dto.quantity, 'MANUAL_IN', dto.unitCost ?? 0, dto.notes);
  }

  manualOut(user: AuthUser, dto: ManualStockDto) {
    return this.changeByDelta(user, dto.productId, -dto.quantity, 'MANUAL_OUT', dto.unitCost ?? 0, dto.notes);
  }

  async adjust(user: AuthUser, dto: AdjustStockDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    await this.assertProduct(user, dto.productId);
    await this.db.transaction(async (client) => {
      const current = await this.ensureStock(client, user, dto.productId);
      const delta = dto.finalQuantity - current;
      if (delta === 0) return;
      const type = delta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT';
      await this.applyDelta(client, user, dto.productId, delta, type, 0, dto.notes ?? 'Ajustement stock');
    });
    return this.findAll(user);
  }

  private async changeByDelta(user: AuthUser, productId: string, delta: number, type: string, unitCost: number, notes?: string) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    await this.assertProduct(user, productId);
    await this.db.transaction(async (client) => {
      await this.ensureStock(client, user, productId);
      await this.applyDelta(client, user, productId, delta, type, unitCost, notes);
    });
    return this.findAll(user);
  }

  private async ensureStock(client: DbClient, user: AuthUser, productId: string) {
    await client.query(
      `
      INSERT INTO stocks (tenant_id, site_id, product_id, quantity, min_quantity)
      SELECT $1, $2, $3, 0, COALESCE(p.min_stock, 0)
      FROM products p
      WHERE p.tenant_id=$1 AND p.product_id=$3
      ON CONFLICT (tenant_id, site_id, product_id) DO NOTHING
      `,
      [user.tenantId, user.siteId, productId],
    );
    const current = await client.query(
      'SELECT quantity FROM stocks WHERE tenant_id=$1 AND site_id=$2 AND product_id=$3 FOR UPDATE',
      [user.tenantId, user.siteId, productId],
    );
    return Number(current.rows[0]?.quantity ?? 0);
  }

  private async applyDelta(client: DbClient, user: AuthUser, productId: string, delta: number, movementType: string, unitCost: number, notes?: string) {
    const current = await this.ensureStock(client, user, productId);
    const next = current + delta;
    if (next < 0) throw new Error('STOCK_INSUFFICIENT');
    await client.query(
      'UPDATE stocks SET quantity=$4, updated_at=CURRENT_TIMESTAMP WHERE tenant_id=$1 AND site_id=$2 AND product_id=$3',
      [user.tenantId, user.siteId, productId, next],
    );
    await client.query(
      `
      INSERT INTO stock_movements (tenant_id, site_id, product_id, movement_type, quantity, unit_cost, reference_type, notes, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,'MANUAL',$7,$8)
      `,
      [user.tenantId, user.siteId, productId, movementType, Math.abs(delta), unitCost, notes ?? null, user.userId],
    );
  }

  private async assertProduct(user: AuthUser, productId: string) {
    const result = await this.db.query('SELECT 1 FROM products WHERE tenant_id=$1 AND product_id=$2 AND is_active=true', [user.tenantId, productId]);
    if (!result.rows[0]) throw new Error('PRODUCT_NOT_IN_TENANT');
  }

  private toStockItem(row: any) {
    const quantity = Number(row.quantity);
    const minStock = Number(row.min_stock);
    return {
      productId: row.product_id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      categoryId: row.category_id,
      categoryName: row.category_name,
      quantity,
      minStock,
      unit: row.unit,
      isActive: row.is_active,
      status: quantity <= 0 ? 'RUPTURE' : quantity <= minStock ? 'FAIBLE' : 'OK',
      updatedAt: row.updated_at,
    };
  }

  private toMovement(row: any) {
    return {
      movementId: row.movement_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      productId: row.product_id,
      productName: row.product_name,
      movementType: row.movement_type,
      quantity: Number(row.quantity),
      unitCost: Number(row.unit_cost ?? 0),
      referenceType: row.reference_type,
      referenceId: row.reference_id,
      notes: row.notes,
      createdBy: row.created_by,
      createdAt: row.created_at,
    };
  }
}

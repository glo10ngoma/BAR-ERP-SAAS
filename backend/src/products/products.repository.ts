import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

type ProductRow = {
  product_id: string;
  tenant_id: string;
  category_id: string | null;
  category_name: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  image_url: string | null;
  purchase_price: string;
  sale_price: string;
  current_stock: string;
  min_stock: string;
  unit: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

type ProductData = {
  categoryId: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  imageUrl: string | null;
  purchasePrice: number;
  salePrice: number;
  minStock: number;
  unit: string;
  isActive: boolean;
};

@Injectable()
export class ProductsRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(user: AuthUser, categoryId?: string) {
    const result = await this.db.query<ProductRow>(
      `
      SELECT
        p.product_id,
        p.tenant_id,
        p.category_id,
        c.name AS category_name,
        p.name,
        p.sku,
        p.barcode,
        p.description,
        p.image_url,
        p.purchase_price,
        p.sale_price,
        COALESCE(SUM(s.quantity), 0) AS current_stock,
        p.min_stock,
        p.unit,
        p.is_active,
        p.created_at,
        p.updated_at
      FROM products p
      LEFT JOIN product_categories c ON c.category_id = p.category_id AND c.tenant_id = p.tenant_id
      LEFT JOIN stocks s ON s.product_id = p.product_id AND s.tenant_id = p.tenant_id
      WHERE p.tenant_id = $1
        AND ($2::uuid IS NULL OR p.category_id = $2::uuid)
      GROUP BY p.product_id, c.name
      ORDER BY p.name ASC
      `,
      [user.tenantId, categoryId ?? null],
    );

    return result.rows.map(this.toProduct);
  }

  async findOne(user: AuthUser, productId: string) {
    const result = await this.db.query<ProductRow>(
      `
      SELECT
        p.product_id,
        p.tenant_id,
        p.category_id,
        c.name AS category_name,
        p.name,
        p.sku,
        p.barcode,
        p.description,
        p.image_url,
        p.purchase_price,
        p.sale_price,
        COALESCE(SUM(s.quantity), 0) AS current_stock,
        p.min_stock,
        p.unit,
        p.is_active,
        p.created_at,
        p.updated_at
      FROM products p
      LEFT JOIN product_categories c ON c.category_id = p.category_id AND c.tenant_id = p.tenant_id
      LEFT JOIN stocks s ON s.product_id = p.product_id AND s.tenant_id = p.tenant_id
      WHERE p.tenant_id = $1 AND p.product_id = $2
      GROUP BY p.product_id, c.name
      LIMIT 1
      `,
      [user.tenantId, productId],
    );

    return result.rows[0] ? this.toProduct(result.rows[0]) : null;
  }

  async create(user: AuthUser, dto: CreateProductDto) {
    const data = await this.prepareData(user, {
      categoryId: dto.categoryId ?? null,
      name: dto.name,
      sku: dto.sku ?? null,
      barcode: dto.barcode ?? null,
      description: dto.description ?? null,
      imageUrl: dto.imageUrl ?? null,
      purchasePrice: dto.purchasePrice ?? 0,
      salePrice: dto.salePrice,
      minStock: dto.minStock ?? 0,
      unit: dto.unit ?? 'piece',
      isActive: dto.isActive ?? true,
    });

    try {
      const result = await this.db.query<{ product_id: string }>(
        `
        INSERT INTO products (
          tenant_id, category_id, name, sku, barcode, description, image_url,
          purchase_price, sale_price, min_stock, unit, is_active
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING product_id
        `,
        [
          user.tenantId,
          data.categoryId,
          data.name,
          data.sku,
          data.barcode,
          data.description,
          data.imageUrl,
          data.purchasePrice,
          data.salePrice,
          data.minStock,
          data.unit,
          data.isActive,
        ],
      );

      return this.findOne(user, result.rows[0].product_id);
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async update(user: AuthUser, productId: string, dto: UpdateProductDto) {
    const current = await this.findOne(user, productId);
    if (!current) return null;

    const data = await this.prepareData(user, {
      categoryId: dto.categoryId === undefined ? current.categoryId : dto.categoryId,
      name: dto.name ?? current.name,
      sku: dto.sku === undefined ? current.sku : dto.sku,
      barcode: dto.barcode === undefined ? current.barcode : dto.barcode,
      description: dto.description === undefined ? current.description : dto.description,
      imageUrl: dto.imageUrl === undefined ? current.imageUrl : dto.imageUrl,
      purchasePrice: dto.purchasePrice ?? current.purchasePrice,
      salePrice: dto.salePrice ?? current.salePrice,
      minStock: dto.minStock ?? current.minStock,
      unit: dto.unit ?? current.unit,
      isActive: dto.isActive ?? current.isActive,
    });

    try {
      await this.db.query(
        `
        UPDATE products
        SET category_id = $3,
            name = $4,
            sku = $5,
            barcode = $6,
            description = $7,
            image_url = $8,
            purchase_price = $9,
            sale_price = $10,
            min_stock = $11,
            unit = $12,
            is_active = $13,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = $1 AND product_id = $2
        `,
        [
          user.tenantId,
          productId,
          data.categoryId,
          data.name,
          data.sku,
          data.barcode,
          data.description,
          data.imageUrl,
          data.purchasePrice,
          data.salePrice,
          data.minStock,
          data.unit,
          data.isActive,
        ],
      );

      return this.findOne(user, productId);
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async remove(user: AuthUser, productId: string) {
    const result = await this.db.query<{ product_id: string }>(
      `
      UPDATE products
      SET is_active = false, updated_at = CURRENT_TIMESTAMP
      WHERE tenant_id = $1 AND product_id = $2
      RETURNING product_id
      `,
      [user.tenantId, productId],
    );

    return result.rows[0] ? this.findOne(user, result.rows[0].product_id) : null;
  }

  private async prepareData(user: AuthUser, data: ProductData) {
    if (data.salePrice < data.purchasePrice) throw new Error('INVALID_PRODUCT_PRICES');
    if (data.categoryId) await this.assertCategoryInTenant(user, data.categoryId);

    return {
      ...data,
      name: data.name.trim(),
      sku: data.sku?.trim() || null,
      barcode: data.barcode?.trim() || null,
      description: data.description?.trim() || null,
      imageUrl: data.imageUrl?.trim() || null,
      unit: data.unit.trim() || 'piece',
    };
  }

  private async assertCategoryInTenant(user: AuthUser, categoryId: string) {
    const result = await this.db.query<{ total: number }>(
      `
      SELECT COUNT(*)::int AS total
      FROM product_categories
      WHERE tenant_id = $1 AND category_id = $2 AND is_active = true
      `,
      [user.tenantId, categoryId],
    );

    if (Number(result.rows[0]?.total ?? 0) !== 1) throw new Error('CATEGORY_NOT_IN_TENANT');
  }

  private handleDatabaseError(error: unknown): never {
    const detail = String((error as { detail?: string }).detail ?? '');
    if ((error as { code?: string }).code === '23505') {
      if (detail.includes('barcode')) throw new Error('PRODUCT_BARCODE_EXISTS');
      throw new Error('PRODUCT_SKU_EXISTS');
    }
    throw error;
  }

  private toProduct(row: ProductRow) {
    const purchasePrice = Number(row.purchase_price);
    const salePrice = Number(row.sale_price);
    const marginAmount = salePrice - purchasePrice;
    const marginRate = salePrice > 0 ? (marginAmount / salePrice) * 100 : 0;

    return {
      productId: row.product_id,
      tenantId: row.tenant_id,
      categoryId: row.category_id,
      categoryName: row.category_name,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      description: row.description,
      imageUrl: row.image_url,
      purchasePrice,
      salePrice,
      marginAmount,
      marginRate,
      currentStock: Number(row.current_stock),
      minStock: Number(row.min_stock),
      unit: row.unit,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

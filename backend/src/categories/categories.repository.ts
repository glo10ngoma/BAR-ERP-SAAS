import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

type CategoryRow = {
  category_id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

@Injectable()
export class CategoriesRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(user: AuthUser) {
    const result = await this.db.query<CategoryRow>(
      `
      SELECT category_id, tenant_id, name, description, is_active, created_at, updated_at
      FROM product_categories
      WHERE tenant_id = $1
      ORDER BY name ASC
      `,
      [user.tenantId],
    );

    return result.rows.map(this.toCategory);
  }

  async findOne(user: AuthUser, categoryId: string) {
    const result = await this.db.query<CategoryRow>(
      `
      SELECT category_id, tenant_id, name, description, is_active, created_at, updated_at
      FROM product_categories
      WHERE tenant_id = $1 AND category_id = $2
      LIMIT 1
      `,
      [user.tenantId, categoryId],
    );

    return result.rows[0] ? this.toCategory(result.rows[0]) : null;
  }

  async create(user: AuthUser, dto: CreateCategoryDto) {
    try {
      const result = await this.db.query<CategoryRow>(
        `
        INSERT INTO product_categories (tenant_id, name, description, is_active)
        VALUES ($1, $2, $3, $4)
        RETURNING category_id, tenant_id, name, description, is_active, created_at, updated_at
        `,
        [user.tenantId, dto.name.trim(), dto.description?.trim() || null, dto.isActive ?? true],
      );

      return this.toCategory(result.rows[0]);
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async update(user: AuthUser, categoryId: string, dto: UpdateCategoryDto) {
    const current = await this.findOne(user, categoryId);
    if (!current) return null;

    try {
      const result = await this.db.query<CategoryRow>(
        `
        UPDATE product_categories
        SET name = $3,
            description = $4,
            is_active = $5,
            updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = $1 AND category_id = $2
        RETURNING category_id, tenant_id, name, description, is_active, created_at, updated_at
        `,
        [
          user.tenantId,
          categoryId,
          dto.name?.trim() ?? current.name,
          dto.description === undefined ? current.description : dto.description?.trim() || null,
          dto.isActive ?? current.isActive,
        ],
      );

      return result.rows[0] ? this.toCategory(result.rows[0]) : null;
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async remove(user: AuthUser, categoryId: string) {
    const result = await this.db.query<CategoryRow>(
      `
      UPDATE product_categories
      SET is_active = false, updated_at = CURRENT_TIMESTAMP
      WHERE tenant_id = $1 AND category_id = $2
      RETURNING category_id, tenant_id, name, description, is_active, created_at, updated_at
      `,
      [user.tenantId, categoryId],
    );

    return result.rows[0] ? this.toCategory(result.rows[0]) : null;
  }

  private handleDatabaseError(error: unknown): never {
    if ((error as { code?: string }).code === '23505') throw new Error('CATEGORY_NAME_EXISTS');
    throw error;
  }

  private toCategory(row: CategoryRow) {
    return {
      categoryId: row.category_id,
      tenantId: row.tenant_id,
      name: row.name,
      description: row.description,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

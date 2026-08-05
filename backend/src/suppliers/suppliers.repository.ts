import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

type SupplierRow = {
  supplier_id: string;
  tenant_id: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  contact_person: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

@Injectable()
export class SuppliersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(user: AuthUser) {
    const result = await this.db.query<SupplierRow>(
      `
      SELECT supplier_id, tenant_id, name, phone, email, address, contact_person, is_active, created_at, updated_at
      FROM suppliers
      WHERE tenant_id = $1
      ORDER BY COALESCE(name, '')
      `,
      [user.tenantId],
    );

    return result.rows.map(this.toSupplier);
  }

  async findOne(user: AuthUser, supplierId: string) {
    const result = await this.db.query<SupplierRow>(
      `
      SELECT supplier_id, tenant_id, name, phone, email, address, contact_person, is_active, created_at, updated_at
      FROM suppliers
      WHERE tenant_id = $1 AND supplier_id = $2
      LIMIT 1
      `,
      [user.tenantId, supplierId],
    );

    return result.rows[0] ? this.toSupplier(result.rows[0]) : null;
  }

  async create(user: AuthUser, dto: CreateSupplierDto) {
    const name = this.required(dto.name);

    try {
      const result = await this.db.query<SupplierRow>(
        `
        INSERT INTO suppliers (
          tenant_id,
          site_id,
          created_by,
          name,
          phone,
          email,
          address,
          contact_person,
          is_active
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING supplier_id, tenant_id, name, phone, email, address, contact_person, is_active, created_at, updated_at
        `,
        [
          user.tenantId,
          user.siteId ?? null,
          user.userId,
          name,
          this.optional(dto.phone),
          this.optional(dto.email),
          this.optional(dto.address),
          this.optional(dto.contactPerson),
          dto.isActive ?? true,
        ],
      );

      return this.toSupplier(result.rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'create');
    }
  }

  async update(user: AuthUser, supplierId: string, dto: UpdateSupplierDto) {
    const current = await this.findOne(user, supplierId);
    if (!current) return null;

    const name = dto.name === undefined ? current.name : this.required(dto.name);
    const phone = dto.phone === undefined ? current.phone : this.optional(dto.phone);
    const email = dto.email === undefined ? current.email : this.optional(dto.email);
    const address = dto.address === undefined ? current.address : this.optional(dto.address);
    const contactPerson = dto.contactPerson === undefined ? current.contactPerson : this.optional(dto.contactPerson);
    const isActive = dto.isActive === undefined ? current.isActive : dto.isActive;

    try {
      const result = await this.db.query<SupplierRow>(
        `
        UPDATE suppliers
        SET name = $3,
            phone = $4,
            email = $5,
            address = $6,
            contact_person = $7,
            is_active = $8
        WHERE tenant_id = $1 AND supplier_id = $2
        RETURNING supplier_id, tenant_id, name, phone, email, address, contact_person, is_active, created_at, updated_at
        `,
        [user.tenantId, supplierId, name, phone, email, address, contactPerson, isActive],
      );

      return result.rows[0] ? this.toSupplier(result.rows[0]) : null;
    } catch (error) {
      this.handleDatabaseError(error, 'update');
    }
  }

  async remove(user: AuthUser, supplierId: string) {
    const result = await this.db.query<SupplierRow>(
      `
      UPDATE suppliers
      SET is_active = false
      WHERE tenant_id = $1 AND supplier_id = $2
      RETURNING supplier_id, tenant_id, name, phone, email, address, contact_person, is_active, created_at, updated_at
      `,
      [user.tenantId, supplierId],
    );

    return result.rows[0] ? this.toSupplier(result.rows[0]) : null;
  }

  private handleDatabaseError(error: unknown, context: 'create' | 'update'): never {
    const dbError = error as { code?: string; detail?: string; constraint?: string };
    const detail = `${dbError.constraint ?? ''} ${dbError.detail ?? ''}`.toLowerCase();

    if (dbError.code === '23505') {
      if (detail.includes('email')) {
        throw new Error('SUPPLIER_EMAIL_ALREADY_EXISTS');
      }
      throw new Error('SUPPLIER_NAME_EXISTS');
    }

    if (dbError.code === '23502' && detail.includes('name')) {
      throw new Error('SUPPLIER_NAME_REQUIRED');
    }

    if (context === 'create') {
      console.error('supplier create error', dbError);
      throw new Error('SUPPLIER_CREATE_FAILED');
    }

    console.error('supplier update error', dbError);
    throw new Error('SUPPLIER_UPDATE_FAILED');
  }

  private required(value: string | undefined): string {
    const normalized = value?.trim();
    if (!normalized) {
      throw new Error('SUPPLIER_NAME_REQUIRED');
    }
    return normalized;
  }

  private optional(value?: string | null) {
    if (value === undefined || value === null) return null;
    const normalized = value.trim();
    return normalized || null;
  }

  private toSupplier(row: SupplierRow) {
    return {
      supplierId: row.supplier_id,
      tenantId: row.tenant_id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      contactPerson: row.contact_person,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

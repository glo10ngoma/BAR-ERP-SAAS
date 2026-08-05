import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

type SettingsRow = {
  setting_id: string;
  tenant_id: string;
  site_id: string | null;
  business_name: string;
  address: string | null;
  phone: string | null;
  currency: string;
  receipt_footer: string | null;
  tax_enabled: boolean;
  tax_rate: string;
  logo_url: string | null;
  created_at: Date;
  updated_at: Date;
};

@Injectable()
export class SettingsRepository {
  constructor(private readonly db: DatabaseService) {}

  async findCurrent(user: AuthUser) {
    const result = await this.db.query<SettingsRow>(
      `
      SELECT setting_id, tenant_id, site_id, business_name, address, phone, currency,
             receipt_footer, tax_enabled, tax_rate, logo_url, created_at, updated_at
      FROM settings
      WHERE tenant_id = $1
        AND site_id IS NOT DISTINCT FROM $2::uuid
      LIMIT 1
      `,
      [user.tenantId, user.siteId ?? null],
    );

    if (result.rows[0]) return this.toSettings(result.rows[0]);
    return this.createDefault(user);
  }

  async update(user: AuthUser, dto: UpdateSettingsDto) {
    const current = await this.findCurrent(user);

    const result = await this.db.query<SettingsRow>(
      `
      INSERT INTO settings (
        tenant_id, site_id, business_name, address, phone, currency,
        receipt_footer, tax_enabled, tax_rate, logo_url
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (tenant_id, site_id_key)
      DO UPDATE SET
        business_name = EXCLUDED.business_name,
        address = EXCLUDED.address,
        phone = EXCLUDED.phone,
        currency = EXCLUDED.currency,
        receipt_footer = EXCLUDED.receipt_footer,
        tax_enabled = EXCLUDED.tax_enabled,
        tax_rate = EXCLUDED.tax_rate,
        logo_url = EXCLUDED.logo_url,
        updated_at = CURRENT_TIMESTAMP
      RETURNING setting_id, tenant_id, site_id, business_name, address, phone, currency,
                receipt_footer, tax_enabled, tax_rate, logo_url, created_at, updated_at
      `,
      [
        user.tenantId,
        user.siteId ?? null,
        dto.businessName?.trim() || current.businessName,
        dto.address === undefined ? current.address : dto.address?.trim() || null,
        dto.phone === undefined ? current.phone : dto.phone?.trim() || null,
        dto.currency ?? current.currency,
        dto.receiptFooter === undefined ? current.receiptFooter : dto.receiptFooter?.trim() || null,
        dto.taxEnabled ?? current.taxEnabled,
        dto.taxRate ?? current.taxRate,
        dto.logoUrl === undefined ? current.logoUrl : dto.logoUrl?.trim() || null,
      ],
    );

    return this.toSettings(result.rows[0]);
  }

  private async createDefault(user: AuthUser) {
    const tenant = await this.db.query<{ tenant_name: string }>(
      'SELECT tenant_name FROM tenants WHERE tenant_id = $1 LIMIT 1',
      [user.tenantId],
    );

    const result = await this.db.query<SettingsRow>(
      `
      INSERT INTO settings (tenant_id, site_id, business_name, currency, tax_enabled, tax_rate)
      VALUES ($1, $2, $3, 'CDF', false, 0)
      ON CONFLICT (tenant_id, site_id_key) DO UPDATE SET updated_at = settings.updated_at
      RETURNING setting_id, tenant_id, site_id, business_name, address, phone, currency,
                receipt_footer, tax_enabled, tax_rate, logo_url, created_at, updated_at
      `,
      [user.tenantId, user.siteId ?? null, tenant.rows[0]?.tenant_name ?? 'BAR ERP SAAS'],
    );

    return this.toSettings(result.rows[0]);
  }

  private toSettings(row: SettingsRow) {
    return {
      settingId: row.setting_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      businessName: row.business_name,
      address: row.address,
      phone: row.phone,
      currency: row.currency,
      receiptFooter: row.receipt_footer,
      taxEnabled: row.tax_enabled,
      taxRate: Number(row.tax_rate),
      logoUrl: row.logo_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

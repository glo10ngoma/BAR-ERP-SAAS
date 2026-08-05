import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class ReportsRepository {
  constructor(private readonly db: DatabaseService) {}

  async sales(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      SELECT s.validated_at::date AS date, s.sale_number AS ticket_number,
             u.full_name AS seller, s.total_amount, s.payment_method, s.status
      FROM sales s
      LEFT JOIN users u ON u.user_id=s.validated_by AND u.tenant_id=s.tenant_id
      WHERE s.tenant_id=$1
        AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
        AND s.created_at >= COALESCE($3::timestamp, CURRENT_DATE)
        AND s.created_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      ORDER BY s.created_at DESC
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    return result.rows.map((row) => ({
      date: row.date,
      ticketNumber: row.ticket_number,
      seller: row.seller,
      totalAmount: Number(row.total_amount ?? 0),
      paymentMethod: row.payment_method,
      status: row.status,
    }));
  }

  async cash(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      SELECT cs.opened_at::date AS date, cs.opening_amount,
             COALESCE(SUM(CASE WHEN cm.movement_type='SALE_PAYMENT' THEN cm.amount ELSE 0 END), 0) AS sales_cash_total,
             COALESCE(SUM(CASE WHEN cm.movement_type='EXPENSE_OUT' THEN cm.amount ELSE 0 END), 0) AS expenses_total,
             COALESCE(cs.expected_amount, cs.opening_amount
               + COALESCE(SUM(CASE WHEN cm.movement_type='SALE_PAYMENT' THEN cm.amount ELSE 0 END), 0)
               - COALESCE(SUM(CASE WHEN cm.movement_type='EXPENSE_OUT' THEN cm.amount ELSE 0 END), 0)
             ) AS expected_amount,
             cs.closing_amount AS counted_amount, cs.difference_amount, cs.status
      FROM cash_sessions cs
      LEFT JOIN cash_movements cm ON cm.cash_session_id=cs.cash_session_id AND cm.tenant_id=cs.tenant_id
      WHERE cs.tenant_id=$1
        AND ($2::uuid IS NULL OR cs.site_id=$2::uuid)
        AND cs.opened_at >= COALESCE($3::timestamp, CURRENT_DATE)
        AND cs.opened_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      GROUP BY cs.cash_session_id
      ORDER BY cs.opened_at DESC
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    return result.rows.map((row) => ({
      date: row.date,
      openingAmount: Number(row.opening_amount ?? 0),
      salesCashTotal: Number(row.sales_cash_total ?? 0),
      expensesTotal: Number(row.expenses_total ?? 0),
      expectedAmount: Number(row.expected_amount ?? 0),
      countedAmount: row.counted_amount === null ? null : Number(row.counted_amount),
      differenceAmount: row.difference_amount === null ? null : Number(row.difference_amount),
      status: row.status,
    }));
  }

  async stockMovements(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      SELECT sm.created_at, p.name AS product_name, sm.movement_type, sm.quantity,
             sm.unit_cost, sm.reference_type, sm.notes, u.full_name AS created_by_name
      FROM stock_movements sm
      JOIN products p ON p.product_id=sm.product_id AND p.tenant_id=sm.tenant_id
      LEFT JOIN users u ON u.user_id=sm.created_by AND u.tenant_id=sm.tenant_id
      WHERE sm.tenant_id=$1
        AND ($2::uuid IS NULL OR sm.site_id=$2::uuid)
        AND sm.created_at >= COALESCE($3::timestamp, CURRENT_DATE)
        AND sm.created_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      ORDER BY sm.created_at DESC
      LIMIT 1000
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    return result.rows.map((row) => ({
      createdAt: row.created_at,
      productName: row.product_name,
      movementType: row.movement_type,
      quantity: Number(row.quantity ?? 0),
      unitCost: Number(row.unit_cost ?? 0),
      referenceType: row.reference_type,
      notes: row.notes,
      createdByName: row.created_by_name,
    }));
  }

  async margins(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      SELECT p.name AS product_name, COALESCE(SUM(si.quantity), 0) AS quantity_sold,
             p.purchase_price, si.unit_price AS sale_price,
             (si.unit_price - p.purchase_price) AS margin_amount,
             COALESCE(SUM((si.unit_price - p.purchase_price) * si.quantity), 0) AS total_margin
      FROM sales s
      JOIN sale_items si ON si.sale_id=s.sale_id AND si.tenant_id=s.tenant_id
      JOIN products p ON p.product_id=si.product_id AND p.tenant_id=si.tenant_id
      WHERE s.tenant_id=$1
        AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
        AND s.status='VALIDATED'
        AND s.validated_at >= COALESCE($3::timestamp, CURRENT_DATE)
        AND s.validated_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      GROUP BY p.product_id, p.name, p.purchase_price, si.unit_price
      ORDER BY total_margin DESC
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    return result.rows.map((row) => ({
      productName: row.product_name,
      quantitySold: Number(row.quantity_sold ?? 0),
      purchasePrice: Number(row.purchase_price ?? 0),
      salePrice: Number(row.sale_price ?? 0),
      marginAmount: Number(row.margin_amount ?? 0),
      totalMargin: Number(row.total_margin ?? 0),
    }));
  }
}

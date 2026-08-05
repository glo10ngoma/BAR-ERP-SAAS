import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class DashboardRepository {
  constructor(private readonly db: DatabaseService) {}

  async today(user: AuthUser) {
    const [summary, topProducts, lowStock] = await Promise.all([
      this.summary(user),
      this.topProducts(user),
      this.lowStock(user),
    ]);

    return {
      totalSales: summary.totalSales,
      totalProfit: summary.totalProfit,
      ticketCount: summary.ticketCount,
      cashBalanceExpected: summary.cashBalanceExpected,
      totalExpenses: summary.totalExpenses,
      topProducts,
      lowStockCount: lowStock.length,
    };
  }

  async summary(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      WITH sale_totals AS (
        SELECT
          COUNT(DISTINCT s.sale_id)::int AS ticket_count,
          COALESCE(SUM(s.total_amount), 0) AS total_sales
        FROM sales s
        WHERE s.tenant_id=$1
          AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
          AND s.status='VALIDATED'
          AND s.validated_at >= COALESCE($3::timestamp, CURRENT_DATE)
          AND s.validated_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      ),
      profit_totals AS (
        SELECT
          COALESCE(SUM((si.unit_price - p.purchase_price) * si.quantity), 0) AS total_profit
        FROM sales s
        JOIN sale_items si ON si.sale_id=s.sale_id AND si.tenant_id=s.tenant_id
        JOIN products p ON p.product_id=si.product_id AND p.tenant_id=si.tenant_id
        WHERE s.tenant_id=$1
          AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
          AND s.status='VALIDATED'
          AND s.validated_at >= COALESCE($3::timestamp, CURRENT_DATE)
          AND s.validated_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      ),
      cash_totals AS (
        SELECT
          COALESCE(SUM(CASE WHEN cm.movement_type='SALE_PAYMENT' THEN cm.amount ELSE 0 END), 0) AS cash_in,
          COALESCE(SUM(CASE WHEN cm.movement_type='EXPENSE_OUT' THEN cm.amount ELSE 0 END), 0) AS expenses
        FROM cash_movements cm
        WHERE cm.tenant_id=$1
          AND ($2::uuid IS NULL OR cm.site_id=$2::uuid)
          AND cm.created_at >= COALESCE($3::timestamp, CURRENT_DATE)
          AND cm.created_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      ),
      opening_totals AS (
        SELECT COALESCE(SUM(cs.opening_amount), 0) AS opening_amount
        FROM cash_sessions cs
        WHERE cs.tenant_id=$1
          AND ($2::uuid IS NULL OR cs.site_id=$2::uuid)
          AND cs.opened_at >= COALESCE($3::timestamp, CURRENT_DATE)
          AND cs.opened_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      )
      SELECT st.ticket_count, st.total_sales, pt.total_profit,
             ct.expenses AS total_expenses,
             (ot.opening_amount + ct.cash_in - ct.expenses) AS cash_balance_expected
      FROM sale_totals st
      CROSS JOIN profit_totals pt
      CROSS JOIN cash_totals ct
      CROSS JOIN opening_totals ot
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    const row = result.rows[0] ?? {};
    return {
      ticketCount: Number(row.ticket_count ?? 0),
      totalSales: Number(row.total_sales ?? 0),
      totalProfit: Number(row.total_profit ?? 0),
      totalExpenses: Number(row.total_expenses ?? 0),
      cashBalanceExpected: Number(row.cash_balance_expected ?? 0),
    };
  }

  async topProducts(user: AuthUser, from?: string, to?: string) {
    const result = await this.db.query(
      `
      SELECT p.product_id, p.name AS product_name, COALESCE(SUM(si.quantity), 0) AS quantity_sold,
             COALESCE(SUM(si.line_total), 0) AS total_amount
      FROM sales s
      JOIN sale_items si ON si.sale_id=s.sale_id AND si.tenant_id=s.tenant_id
      JOIN products p ON p.product_id=si.product_id AND p.tenant_id=si.tenant_id
      WHERE s.tenant_id=$1
        AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
        AND s.status='VALIDATED'
        AND s.validated_at >= COALESCE($3::timestamp, CURRENT_DATE)
        AND s.validated_at < COALESCE($4::timestamp + INTERVAL '1 day', CURRENT_DATE + INTERVAL '1 day')
      GROUP BY p.product_id, p.name
      ORDER BY quantity_sold DESC, total_amount DESC
      LIMIT 10
      `,
      [user.tenantId, user.siteId ?? null, from ?? null, to ?? null],
    );
    return result.rows.map((row) => ({
      productId: row.product_id,
      productName: row.product_name,
      quantitySold: Number(row.quantity_sold ?? 0),
      totalAmount: Number(row.total_amount ?? 0),
    }));
  }

  async lowStock(user: AuthUser) {
    const result = await this.db.query(
      `
      SELECT p.product_id, p.name AS product_name, p.sku, COALESCE(s.quantity, 0) AS quantity,
             COALESCE(s.min_quantity, p.min_stock, 0) AS min_stock, p.unit
      FROM products p
      LEFT JOIN stocks s ON s.product_id=p.product_id AND s.tenant_id=p.tenant_id AND ($2::uuid IS NULL OR s.site_id=$2::uuid)
      WHERE p.tenant_id=$1
        AND p.is_active=true
        AND COALESCE(s.quantity, 0) <= COALESCE(s.min_quantity, p.min_stock, 0)
      ORDER BY COALESCE(s.quantity, 0) ASC, p.name ASC
      LIMIT 100
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return result.rows.map((row) => ({
      productId: row.product_id,
      productName: row.product_name,
      sku: row.sku,
      quantity: Number(row.quantity ?? 0),
      minStock: Number(row.min_stock ?? 0),
      unit: row.unit,
    }));
  }
}

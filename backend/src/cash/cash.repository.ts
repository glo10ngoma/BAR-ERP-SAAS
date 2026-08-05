import * as fs from 'fs';
import * as path from 'path';
import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DatabaseService } from '../database/database.service';
import { CloseCashSessionDto } from './dto/close-cash-session.dto';
import { CreateCashExpenseDto } from './dto/create-cash-expense.dto';
import { OpenCashSessionDto } from './dto/open-cash-session.dto';

@Injectable()
export class CashRepository {
  private readonly schemaCache = new Map<string, boolean>();

  constructor(private readonly db: DatabaseService) {}

  async currentSession(user: AuthUser) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const openedByExpr = await this.getOpenedByExpression('cs');
    const result = await this.db.query(
      `
      SELECT cs.*, u.full_name AS opened_by_name
      FROM cash_sessions cs
      LEFT JOIN users u ON u.user_id=${openedByExpr} AND u.tenant_id=cs.tenant_id
      WHERE cs.tenant_id=$1 AND cs.site_id=$2 AND ${openedByExpr}=$3 AND cs.status='OPEN'
      ORDER BY cs.opened_at DESC
      LIMIT 1
      `,
      [user.tenantId, user.siteId, user.userId],
    );
    return result.rows[0] ? this.toSession(result.rows[0]) : null;
  }

  async open(user: AuthUser, dto: OpenCashSessionDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const traceId = `CASH-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const logFile = path.join(process.cwd(), 'logs', 'cash-open-error.log');
    const hasOpenedBy = await this.hasColumn('cash_sessions', 'opened_by');
    const hasUserId = await this.hasColumn('cash_sessions', 'user_id');
    const sessionColumns: string[] = ['tenant_id', 'site_id'];
    const sessionValues: unknown[] = [user.tenantId, user.siteId];
    if (hasUserId) {
      sessionColumns.push('user_id');
      sessionValues.push(user.userId);
    }
    if (hasOpenedBy) {
      sessionColumns.push('opened_by');
      sessionValues.push(user.userId);
    }
    sessionColumns.push('opening_amount', 'notes');
    sessionValues.push(dto.openingAmount ?? 0, dto.notes?.trim() || null);

    try {
      this.logTrace(traceId, '1. recherche session OPEN existante', `
        SELECT cs.*
        FROM cash_sessions cs
        WHERE cs.tenant_id=$1 AND cs.site_id=$2 AND ${await this.getOpenedByExpression('cs')}=$3 AND cs.status='OPEN'
        ORDER BY cs.opened_at DESC
        LIMIT 1
      `, [user.tenantId, user.siteId, user.userId]);

      const existing = await this.safeQuery(
        traceId,
        '1. recherche session OPEN existante',
        `
        SELECT cs.*
        FROM cash_sessions cs
        WHERE cs.tenant_id=$1 AND cs.site_id=$2 AND ${await this.getOpenedByExpression('cs')}=$3 AND cs.status='OPEN'
        ORDER BY cs.opened_at DESC
        LIMIT 1
        `,
        [user.tenantId, user.siteId, user.userId],
      );
      if (existing.rows[0]) throw new Error('CASH_SESSION_ALREADY_OPEN');

      const result = await this.safeQuery(
        traceId,
        '3. insertion cash_sessions',
        `
        INSERT INTO cash_sessions (${sessionColumns.join(', ')})
        VALUES (${sessionColumns.map((_, index) => `$${index + 1}`).join(', ')})
        RETURNING cash_session_id
        `,
        sessionValues,
      );

      if (!result.rows[0]?.cash_session_id) {
        throw new Error('CASH_SESSION_CREATE_FAILED');
      }

      return this.findSession(user, result.rows[0].cash_session_id);
    } catch (error) {
      this.writeCashOpenErrorLog(logFile, traceId, user, error, [
        { step: '1. recherche session OPEN existante', query: `
        SELECT cs.*
        FROM cash_sessions cs
        WHERE cs.tenant_id=$1 AND cs.site_id=$2 AND ${await this.getOpenedByExpression('cs')}=$3 AND cs.status='OPEN'
        ORDER BY cs.opened_at DESC
        LIMIT 1
        `, params: [user.tenantId, user.siteId, user.userId] },
        { step: '3. insertion cash_sessions', query: `
        INSERT INTO cash_sessions (${sessionColumns.join(', ')})
        VALUES (${sessionColumns.map((_, index) => `$${index + 1}`).join(', ')})
        RETURNING cash_session_id
        `, params: sessionValues },
      ]);
      throw error;
    }
  }

  async close(user: AuthUser, dto: CloseCashSessionDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    let sessionId = '';
    await this.db.transaction(async (client) => {
      this.logTrace('CLOSE', '1. lecture session OPEN', `
        SELECT *
        FROM cash_sessions
        WHERE tenant_id=$1 AND site_id=$2 AND ${await this.getOpenedByExpression('cash_sessions')}=$3 AND status='OPEN'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE
      `, [user.tenantId, user.siteId, user.userId]);
      const sessionResult = await this.safeQuery(
        'CLOSE',
        '1. lecture session OPEN',
        `
        SELECT *
        FROM cash_sessions
        WHERE tenant_id=$1 AND site_id=$2 AND ${await this.getOpenedByExpression('cash_sessions')}=$3 AND status='OPEN'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE
        `,
        [user.tenantId, user.siteId, user.userId],
      );
      const session = sessionResult.rows[0];
      if (!session) throw new Error('CASH_SESSION_NOT_OPEN');
      sessionId = session.cash_session_id;

      this.logTrace('CLOSE', '2. calcul totaux caisse', `
        SELECT
          COALESCE(SUM(CASE WHEN movement_type='SALE_PAYMENT' THEN amount ELSE 0 END), 0) AS sales_total,
          COALESCE(SUM(CASE WHEN movement_type='EXPENSE_OUT' THEN amount ELSE 0 END), 0) AS expenses_total
        FROM cash_movements
        WHERE tenant_id=$1 AND site_id=$2 AND cash_session_id=$3
      `, [user.tenantId, user.siteId, sessionId]);
      const totals = await this.safeQuery(
        'CLOSE',
        '2. calcul totaux caisse',
        `
        SELECT
          COALESCE(SUM(CASE WHEN movement_type='SALE_PAYMENT' THEN amount ELSE 0 END), 0) AS sales_total,
          COALESCE(SUM(CASE WHEN movement_type='EXPENSE_OUT' THEN amount ELSE 0 END), 0) AS expenses_total
        FROM cash_movements
        WHERE tenant_id=$1 AND site_id=$2 AND cash_session_id=$3
        `,
        [user.tenantId, user.siteId, sessionId],
      );
      const salesTotal = Number(totals.rows[0]?.sales_total ?? 0);
      const expensesTotal = Number(totals.rows[0]?.expenses_total ?? 0);
      const expected = Number(session.opening_amount ?? 0) + salesTotal - expensesTotal;
      const difference = dto.countedAmount - expected;

      this.logTrace('CLOSE', '3. fermeture cash_sessions', `
        UPDATE cash_sessions
        SET status='CLOSED', closed_by=$4, closing_amount=$5, expected_amount=$6,
            difference_amount=$7, closed_at=CURRENT_TIMESTAMP, notes=COALESCE($8, notes)
        WHERE tenant_id=$1 AND site_id=$2 AND cash_session_id=$3 AND status='OPEN'
      `, [user.tenantId, user.siteId, sessionId, user.userId, dto.countedAmount, expected, difference, dto.notes?.trim() || null]);
      await this.safeQuery(
        'CLOSE',
        '3. fermeture cash_sessions',
        `
        UPDATE cash_sessions
        SET status='CLOSED', closed_by=$4, closing_amount=$5, expected_amount=$6,
            difference_amount=$7, closed_at=CURRENT_TIMESTAMP, notes=COALESCE($8, notes)
        WHERE tenant_id=$1 AND site_id=$2 AND cash_session_id=$3 AND status='OPEN'
        `,
        [user.tenantId, user.siteId, sessionId, user.userId, dto.countedAmount, expected, difference, dto.notes?.trim() || null],
      );
    });
    return this.findSession(user, sessionId);
  }

  async sessions(user: AuthUser) {
    const result = await this.db.query(
      `
      SELECT cs.*, opener.full_name AS opened_by_name, closer.full_name AS closed_by_name
      FROM cash_sessions cs
      LEFT JOIN users opener ON opener.user_id=cs.opened_by AND opener.tenant_id=cs.tenant_id
      LEFT JOIN users closer ON closer.user_id=cs.closed_by AND closer.tenant_id=cs.tenant_id
      WHERE cs.tenant_id=$1 AND ($2::uuid IS NULL OR cs.site_id=$2::uuid)
      ORDER BY cs.opened_at DESC
      LIMIT 200
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return result.rows.map((row) => this.toSession(row));
  }

  async movements(user: AuthUser) {
    const result = await this.db.query(
      `
      SELECT cm.*, s.sale_number, u.full_name AS created_by_name
      FROM cash_movements cm
      LEFT JOIN sales s ON s.sale_id=cm.sale_id AND s.tenant_id=cm.tenant_id
      LEFT JOIN users u ON u.user_id=cm.created_by AND u.tenant_id=cm.tenant_id
      WHERE cm.tenant_id=$1 AND ($2::uuid IS NULL OR cm.site_id=$2::uuid)
      ORDER BY cm.created_at DESC
      LIMIT 300
      `,
      [user.tenantId, user.siteId ?? null],
    );
    return result.rows.map((row) => this.toMovement(row));
  }

  async expense(user: AuthUser, dto: CreateCashExpenseDto) {
    if (!user.siteId) throw new Error('SITE_NOT_ALLOWED');
    const session = await this.currentSession(user);
    if (!session) throw new Error('CASH_SESSION_NOT_OPEN');

    const traceId = `CASH-EXP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this.logTrace(traceId, '1. insertion cash_movements expense', `
      INSERT INTO cash_movements (tenant_id, site_id, cash_session_id, movement_type, amount, reason, category, created_by)
      VALUES ($1,$2,$3,'EXPENSE_OUT',$4,$5,$6,$7)
      RETURNING *
    `, [user.tenantId, user.siteId, session.cashSessionId, dto.amount, dto.reason?.trim(), dto.category?.trim() || null, user.userId]);

    const result = await this.safeQuery(
      traceId,
      '1. insertion cash_movements expense',
      `
      INSERT INTO cash_movements (tenant_id, site_id, cash_session_id, movement_type, amount, reason, category, created_by)
      VALUES ($1,$2,$3,'EXPENSE_OUT',$4,$5,$6,$7)
      RETURNING *
      `,
      [user.tenantId, user.siteId, session.cashSessionId, dto.amount, dto.reason.trim(), dto.category?.trim() || null, user.userId],
    );
    return this.toMovement(result.rows[0]);
  }

  private async findSession(user: AuthUser, sessionId: string) {
    const openedByExpr = await this.getOpenedByExpression('cs');
    const result = await this.db.query(
      `
      SELECT cs.*, opener.full_name AS opened_by_name, closer.full_name AS closed_by_name
      FROM cash_sessions cs
      LEFT JOIN users opener ON opener.user_id=${openedByExpr} AND opener.tenant_id=cs.tenant_id
      LEFT JOIN users closer ON closer.user_id=cs.closed_by AND closer.tenant_id=cs.tenant_id
      WHERE cs.tenant_id=$1 AND cs.cash_session_id=$2 AND ($3::uuid IS NULL OR cs.site_id=$3::uuid)
      LIMIT 1
      `,
      [user.tenantId, sessionId, user.siteId ?? null],
    );
    return result.rows[0] ? this.toSession(result.rows[0]) : null;
  }

  private toSession(row: any) {
    return {
      cashSessionId: row.cash_session_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      openedBy: row.opened_by ?? row.user_id,
      openedByName: row.opened_by_name,
      closedBy: row.closed_by,
      closedByName: row.closed_by_name,
      openingAmount: Number(row.opening_amount ?? 0),
      closingAmount: row.closing_amount === null ? null : Number(row.closing_amount),
      expectedAmount: row.expected_amount === null ? null : Number(row.expected_amount),
      differenceAmount: row.difference_amount === null ? null : Number(row.difference_amount),
      status: row.status,
      notes: row.notes,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
    };
  }

  private toMovement(row: any) {
    return {
      cashMovementId: row.cash_movement_id,
      tenantId: row.tenant_id,
      siteId: row.site_id,
      cashSessionId: row.cash_session_id,
      saleId: row.sale_id,
      saleNumber: row.sale_number,
      movementType: row.movement_type,
      amount: Number(row.amount ?? 0),
      reason: row.reason,
      category: row.category,
      createdBy: row.created_by,
      createdByName: row.created_by_name,
      createdAt: row.created_at,
    };
  }

  private async safeQuery(traceId: string, step: string, query: string, params: unknown[], client?: { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> }) {
    try {
      return await (client ?? this.db).query(query, params);
    } catch (error) {
      this.logDbError(traceId, step, query, params, error);
      throw error;
    }
  }

  private logTrace(traceId: string, step: string, query: string, params: unknown[]) {
    console.log(`[${traceId}] ${step}`);
    console.log(`[${traceId}] SQL ${query.trim()}`);
    console.log(`[${traceId}] PARAMS ${this.maskParams(params)}`);
  }

  private logDbError(traceId: string, step: string, query: string, params: unknown[], error: unknown) {
    const dbError = error as Error & { code?: string; detail?: string; table?: string; column?: string; constraint?: string; stack?: string };
    console.error(`[${traceId}] ${step} FAILED`);
    console.error(dbError);
    if (dbError instanceof Error) {
      console.error(dbError.message);
      console.error(dbError.stack || 'N/A');
    }
    console.error(`PG CODE: ${dbError.code || 'N/A'}`);
    console.error(`PG DETAIL: ${dbError.detail || 'N/A'}`);
    console.error(`PG TABLE: ${dbError.table || 'N/A'}`);
    console.error(`PG COLUMN: ${dbError.column || 'N/A'}`);
    console.error(`PG CONSTRAINT: ${dbError.constraint || 'N/A'}`);
    console.error(`SQL: ${query.trim()}`);
    console.error(`PARAMS: ${this.maskParams(params)}`);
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

  private async getOpenedByExpression(alias = 'cs') {
    const hasOpenedBy = await this.hasColumn('cash_sessions', 'opened_by');
    const hasUserId = await this.hasColumn('cash_sessions', 'user_id');
    if (hasOpenedBy && hasUserId) {
      return `COALESCE(${alias}.opened_by, ${alias}.user_id)`;
    }
    if (hasOpenedBy) {
      return `${alias}.opened_by`;
    }
    return `${alias}.user_id`;
  }

  private writeCashOpenErrorLog(
    filePath: string,
    traceId: string,
    user: AuthUser,
    error: unknown,
    steps: Array<{ step: string; query: string; params: unknown[] }>,
  ) {
    const dbError = error as Error & {
      code?: string;
      detail?: string;
      table?: string;
      column?: string;
      constraint?: string;
      stack?: string;
      message?: string;
    };
    const payload = [
      `timestamp=${new Date().toISOString()}`,
      `traceId=${traceId}`,
      `userId=${user.userId}`,
      `tenantId=${user.tenantId}`,
      `siteId=${user.siteId ?? 'N/A'}`,
      `step=${steps[steps.length - 1]?.step ?? 'N/A'}`,
      `SQLSTATE=${dbError.code || 'N/A'}`,
      `message=${dbError.message || 'N/A'}`,
      `detail=${dbError.detail || 'N/A'}`,
      `table=${dbError.table || 'N/A'}`,
      `column=${dbError.column || 'N/A'}`,
      `constraint=${dbError.constraint || 'N/A'}`,
      `query=${steps.map((s) => `${s.step}: ${s.query.trim()}`).join(' | ')}`,
      `params=${steps.map((s) => `${s.step}: ${this.maskParams(s.params)}`).join(' | ')}`,
      `stack=${dbError.stack || 'N/A'}`,
    ].join('\n');

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, payload, { encoding: 'utf8' });
    this.logDbError(traceId, steps[steps.length - 1]?.step ?? 'cash.open', steps[steps.length - 1]?.query ?? '', steps[steps.length - 1]?.params ?? [], error);
  }
}

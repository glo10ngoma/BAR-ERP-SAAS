import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type UserWithSecurity = {
  userId: string;
  tenantId: string;
  siteId?: string;
  role: string;
  fullName: string;
  email?: string;
  username: string;
  passwordHash: string;
  permissions: string[];
};

@Injectable()
export class AuthRepository {
  private readonly logger = new Logger(AuthRepository.name);

  constructor(private readonly db: DatabaseService) {}

  private getAuthLogPath() {
    return join(process.cwd(), 'logs', 'auth-login-error.log');
  }

  private writeAuthLog(entry: Record<string, unknown>) {
    const logPath = this.getAuthLogPath();
    const logDir = dirname(logPath);
    if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true });
    writeFileSync(logPath, `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
  }

  private logAuthError(step: string, error: any, sql?: string, params?: unknown[]) {
    const entry = {
      timestamp: new Date().toISOString(),
      step,
      sqlstate: error?.code ?? null,
      message: error?.message ?? String(error),
      detail: error?.detail ?? null,
      table: error?.table ?? null,
      column: error?.column ?? null,
      constraint: error?.constraint ?? null,
      sql: sql ?? null,
      params: params?.map((value) => {
        if (typeof value === 'string' && value.includes('@')) return '***';
        return value ?? null;
      }) ?? null,
      stack: error instanceof Error ? error.stack : null,
    };
    this.logger.error(`AUTH_LOGIN_ERROR ${step}`, JSON.stringify(entry));
    this.writeAuthLog(entry);
  }

  async findActiveUserByEmail(email: string): Promise<UserWithSecurity | null> {
    const sql = `
      SELECT
        u.user_id,
        u.tenant_id,
        u.site_id,
        r.role_name,
        u.full_name,
        u.email,
        u.username,
        u.password_hash,
        COALESCE(array_agg(DISTINCT p.permission_code) FILTER (WHERE p.permission_code IS NOT NULL), '{}') AS permissions
      FROM users u
      LEFT JOIN roles r ON r.role_id = u.role_id
      LEFT JOIN role_permissions rp ON rp.role_id = r.role_id
      LEFT JOIN permissions p ON p.permission_id = rp.permission_id
      LEFT JOIN tenants t ON t.tenant_id = u.tenant_id
      WHERE lower(u.email) = lower($1)
        AND u.is_active = true
        AND u.tenant_id IS NOT NULL
        AND COALESCE(t.is_active, true) = true
        AND COALESCE(t.subscription_status, 'ACTIVE') <> 'SUSPENDED'
      GROUP BY u.user_id, u.tenant_id, u.site_id, r.role_name, u.full_name, u.email, u.username, u.password_hash
      LIMIT 1
    `;

    let result;
    try {
      result = await this.db.query<{
        user_id: string;
        tenant_id: string;
        site_id: string | null;
        role_name: string | null;
        full_name: string;
        email: string | null;
        username: string;
        password_hash: string;
        permissions: string[] | null;
      }>(sql, [email]);
    } catch (error) {
      this.logAuthError('findActiveUserByEmail', error, sql, ['<email>']);
      throw error;
    }

    const user = result.rows[0];
    if (!user) return null;

    return {
      userId: user.user_id,
      tenantId: user.tenant_id,
      siteId: user.site_id ?? undefined,
      role: user.role_name ?? 'USER',
      fullName: user.full_name,
      email: user.email ?? undefined,
      username: user.username,
      passwordHash: user.password_hash,
      permissions: user.permissions ?? [],
    };
  }

  async findActiveUserById(userId: string, tenantId: string): Promise<Omit<UserWithSecurity, 'passwordHash'> | null> {
    const sql = `
      SELECT
        u.user_id,
        u.tenant_id,
        u.site_id,
        r.role_name,
        u.full_name,
        u.email,
        u.username,
        COALESCE(array_agg(DISTINCT p.permission_code) FILTER (WHERE p.permission_code IS NOT NULL), '{}') AS permissions
      FROM users u
      LEFT JOIN roles r ON r.role_id = u.role_id
      LEFT JOIN role_permissions rp ON rp.role_id = r.role_id
      LEFT JOIN permissions p ON p.permission_id = rp.permission_id
      LEFT JOIN tenants t ON t.tenant_id = u.tenant_id
      WHERE u.user_id = $1
        AND u.tenant_id = $2
        AND u.is_active = true
        AND COALESCE(t.is_active, true) = true
        AND COALESCE(t.subscription_status, 'ACTIVE') <> 'SUSPENDED'
      GROUP BY u.user_id, u.tenant_id, u.site_id, r.role_name, u.full_name, u.email, u.username
      LIMIT 1
    `;

    let result;
    try {
      result = await this.db.query<{
        user_id: string;
        tenant_id: string;
        site_id: string | null;
        role_name: string | null;
        full_name: string;
        email: string | null;
        username: string;
        permissions: string[] | null;
      }>(sql, [userId, tenantId]);
    } catch (error) {
      this.logAuthError('findActiveUserById', error, sql, ['<userId>', '<tenantId>']);
      throw error;
    }

    const user = result.rows[0];
    if (!user) return null;

    return {
      userId: user.user_id,
      tenantId: user.tenant_id,
      siteId: user.site_id ?? undefined,
      role: user.role_name ?? 'USER',
      fullName: user.full_name,
      email: user.email ?? undefined,
      username: user.username,
      permissions: user.permissions ?? [],
    };
  }

  async findActiveUserSecurityById(userId: string, tenantId: string): Promise<{ userId: string; passwordHash: string } | null> {
    const sql = `
      SELECT user_id, password_hash
      FROM users
      WHERE user_id=$1 AND tenant_id=$2 AND is_active=true
      LIMIT 1
    `;

    try {
      const result = await this.db.query<{ user_id: string; password_hash: string }>(sql, [userId, tenantId]);
      const user = result.rows[0];
      return user ? { userId: user.user_id, passwordHash: user.password_hash } : null;
    } catch (error) {
      this.logAuthError('findActiveUserSecurityById', error, sql, ['<userId>', '<tenantId>']);
      throw error;
    }
  }

  async updatePasswordHash(userId: string, tenantId: string, passwordHash: string) {
    const sql = `
      UPDATE users
      SET password_hash=$3
      WHERE user_id=$1 AND tenant_id=$2 AND is_active=true
    `;

    try {
      await this.db.query(sql, [userId, tenantId, passwordHash]);
    } catch (error) {
      this.logAuthError('updatePasswordHash', error, sql, ['<userId>', '<tenantId>', '<passwordHash>']);
      throw error;
    }
  }
}

import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { ReportsRepository } from './reports.repository';

@Injectable()
export class ReportsService {
  constructor(private readonly repository: ReportsRepository) {}

  sales(user: AuthUser, from?: string, to?: string) {
    return this.repository.sales(user, from, to);
  }

  cash(user: AuthUser, from?: string, to?: string) {
    return this.repository.cash(user, from, to);
  }

  stockMovements(user: AuthUser, from?: string, to?: string) {
    return this.repository.stockMovements(user, from, to);
  }

  margins(user: AuthUser, from?: string, to?: string) {
    return this.repository.margins(user, from, to);
  }
}

import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { DashboardRepository } from './dashboard.repository';

@Injectable()
export class DashboardService {
  constructor(private readonly repository: DashboardRepository) {}

  today(user: AuthUser) {
    return this.repository.today(user);
  }

  summary(user: AuthUser, from?: string, to?: string) {
    return this.repository.summary(user, from, to);
  }

  topProducts(user: AuthUser, from?: string, to?: string) {
    return this.repository.topProducts(user, from, to);
  }

  lowStock(user: AuthUser) {
    return this.repository.lowStock(user);
  }
}

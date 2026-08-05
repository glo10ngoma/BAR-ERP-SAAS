import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { SalesRepository } from './sales.repository';

@Injectable()
export class SalesService {
  constructor(private readonly repository: SalesRepository) {}

  findAll(user: AuthUser) {
    return this.repository.findAll(user);
  }

  async findOne(user: AuthUser, saleId: string) {
    const sale = await this.repository.findOne(user, saleId);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  dailySummary(user: AuthUser) {
    return this.repository.dailySummary(user);
  }
}

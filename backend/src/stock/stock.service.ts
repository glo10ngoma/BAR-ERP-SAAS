import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ManualStockDto } from './dto/manual-stock.dto';
import { StockRepository } from './stock.repository';

@Injectable()
export class StockService {
  constructor(private readonly repository: StockRepository) {}

  findAll(user: AuthUser, categoryId?: string) {
    return this.repository.findAll(user, categoryId);
  }

  low(user: AuthUser) {
    return this.repository.low(user);
  }

  movements(user: AuthUser, productId?: string) {
    return this.repository.movements(user, productId);
  }

  manualIn(user: AuthUser, dto: ManualStockDto) {
    return this.repository.manualIn(user, dto);
  }

  manualOut(user: AuthUser, dto: ManualStockDto) {
    return this.repository.manualOut(user, dto);
  }

  adjust(user: AuthUser, dto: AdjustStockDto) {
    return this.repository.adjust(user, dto);
  }
}

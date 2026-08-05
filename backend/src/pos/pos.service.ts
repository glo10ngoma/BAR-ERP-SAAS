import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { AddSaleItemDto } from '../sales/dto/add-sale-item.dto';
import { CreateSaleDto } from '../sales/dto/create-sale.dto';
import { ValidateSaleDto } from '../sales/dto/validate-sale.dto';
import { UpdateSaleItemDto } from '../sales/dto/update-sale-item.dto';
import { SalesRepository } from '../sales/sales.repository';
import { appendPosSalesLog } from './pos-error-log';

@Injectable()
export class PosService {
  constructor(private readonly salesRepository: SalesRepository) {}

  getStatus() {
    return {
      module: 'pos',
      status: 'ready',
      readyForSprint: 3,
    };
  }

  products(user: AuthUser, categoryId?: string) {
    return this.salesRepository.posProducts(user, categoryId);
  }

  createSale(user: AuthUser, dto: CreateSaleDto) {
    appendPosSalesLog({ timestamp: new Date().toISOString(), traceId: 'POS-SERVICE', step: 'POS CREATE SERVICE', params: ['<user>', '<dto>'] });
    return this.salesRepository.create(user, dto);
  }

  async addItem(user: AuthUser, saleId: string, dto: AddSaleItemDto) {
    const sale = await this.salesRepository.addItem(user, saleId, dto);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  async removeItem(user: AuthUser, saleId: string, itemId: string) {
    const sale = await this.salesRepository.removeItem(user, saleId, itemId);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  async updateItem(user: AuthUser, saleId: string, itemId: string, dto: UpdateSaleItemDto) {
    const sale = await this.salesRepository.updateItem(user, saleId, itemId, dto);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  async validate(user: AuthUser, saleId: string, dto: ValidateSaleDto) {
    const sale = await this.salesRepository.validate(user, saleId, dto);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  async cancel(user: AuthUser, saleId: string) {
    const sale = await this.salesRepository.cancel(user, saleId);
    if (!sale) throw new Error('SALE_NOT_FOUND');
    return sale;
  }

  async ticket(user: AuthUser, saleId: string) {
    const ticket = await this.salesRepository.ticket(user, saleId);
    if (!ticket) throw new Error('SALE_NOT_FOUND');
    return ticket;
  }
}

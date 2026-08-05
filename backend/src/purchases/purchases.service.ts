import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { AddPurchaseItemDto } from './dto/add-purchase-item.dto';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';
import { PurchasesRepository } from './purchases.repository';

@Injectable()
export class PurchasesService {
  constructor(private readonly repository: PurchasesRepository) {}

  findAll(user: AuthUser) {
    return this.repository.findAll(user);
  }

  async findOne(user: AuthUser, purchaseId: string) {
    const purchase = await this.repository.findOne(user, purchaseId);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }

  create(user: AuthUser, dto: CreatePurchaseDto) {
    return this.repository.create(user, dto);
  }

  async update(user: AuthUser, purchaseId: string, dto: UpdatePurchaseDto) {
    const purchase = await this.repository.update(user, purchaseId, dto);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }

  async addItem(user: AuthUser, purchaseId: string, dto: AddPurchaseItemDto) {
    const purchase = await this.repository.addItem(user, purchaseId, dto);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }

  async removeItem(user: AuthUser, purchaseId: string, itemId: string) {
    const purchase = await this.repository.removeItem(user, purchaseId, itemId);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }

  async validate(user: AuthUser, purchaseId: string) {
    const purchase = await this.repository.validate(user, purchaseId);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }

  async cancel(user: AuthUser, purchaseId: string) {
    const purchase = await this.repository.cancel(user, purchaseId);
    if (!purchase) throw new Error('PURCHASE_NOT_FOUND');
    return purchase;
  }
}

import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { SuppliersRepository } from './suppliers.repository';

@Injectable()
export class SuppliersService {
  constructor(private readonly repository: SuppliersRepository) {}

  findAll(user: AuthUser) {
    return this.repository.findAll(user);
  }

  async findOne(user: AuthUser, supplierId: string) {
    const supplier = await this.repository.findOne(user, supplierId);
    if (!supplier) throw new Error('SUPPLIER_NOT_FOUND');
    return supplier;
  }

  create(user: AuthUser, dto: CreateSupplierDto) {
    return this.repository.create(user, dto);
  }

  async update(user: AuthUser, supplierId: string, dto: UpdateSupplierDto) {
    const supplier = await this.repository.update(user, supplierId, dto);
    if (!supplier) throw new Error('SUPPLIER_NOT_FOUND');
    return supplier;
  }

  async remove(user: AuthUser, supplierId: string) {
    const supplier = await this.repository.remove(user, supplierId);
    if (!supplier) throw new Error('SUPPLIER_NOT_FOUND');
    return supplier;
  }
}

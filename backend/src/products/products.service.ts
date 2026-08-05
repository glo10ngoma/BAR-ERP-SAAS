import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsRepository } from './products.repository';

@Injectable()
export class ProductsService {
  constructor(private readonly repository: ProductsRepository) {}

  findAll(user: AuthUser, categoryId?: string) {
    return this.repository.findAll(user, categoryId);
  }

  async findOne(user: AuthUser, productId: string) {
    const product = await this.repository.findOne(user, productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    return product;
  }

  create(user: AuthUser, dto: CreateProductDto) {
    return this.repository.create(user, dto);
  }

  async update(user: AuthUser, productId: string, dto: UpdateProductDto) {
    const product = await this.repository.update(user, productId, dto);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    return product;
  }

  async remove(user: AuthUser, productId: string) {
    const product = await this.repository.remove(user, productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    return product;
  }
}

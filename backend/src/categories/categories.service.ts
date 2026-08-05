import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { CategoriesRepository } from './categories.repository';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly repository: CategoriesRepository) {}

  findAll(user: AuthUser) {
    return this.repository.findAll(user);
  }

  async findOne(user: AuthUser, categoryId: string) {
    const category = await this.repository.findOne(user, categoryId);
    if (!category) throw new Error('CATEGORY_NOT_FOUND');
    return category;
  }

  create(user: AuthUser, dto: CreateCategoryDto) {
    return this.repository.create(user, dto);
  }

  async update(user: AuthUser, categoryId: string, dto: UpdateCategoryDto) {
    const category = await this.repository.update(user, categoryId, dto);
    if (!category) throw new Error('CATEGORY_NOT_FOUND');
    return category;
  }

  async remove(user: AuthUser, categoryId: string) {
    const category = await this.repository.remove(user, categoryId);
    if (!category) throw new Error('CATEGORY_NOT_FOUND');
    return category;
  }
}

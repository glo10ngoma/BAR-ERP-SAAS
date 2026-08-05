import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller(['products', 'articles'])
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  @RequirePermission('products.read')
  @ApiOperation({ summary: 'Liste des produits du bar' })
  findAll(@CurrentUser() user: AuthUser, @Query('categoryId') categoryId?: string) {
    return this.service.findAll(user, categoryId);
  }

  @Get(':id')
  @RequirePermission('products.read')
  @ApiOperation({ summary: 'Detail produit du tenant courant' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user, id);
  }

  @Post()
  @RequirePermission('products.create')
  @ApiOperation({ summary: 'Creer un produit du bar' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('products.update')
  @ApiOperation({ summary: 'Modifier un produit du bar' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('products.delete')
  @ApiOperation({ summary: 'Desactiver un produit du bar' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.remove(user, id);
  }
}

import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AddPurchaseItemDto } from './dto/add-purchase-item.dto';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';
import { PurchasesService } from './purchases.service';

@ApiTags('purchases')
@ApiBearerAuth()
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly service: PurchasesService) {}

  @Get()
  @RequirePermission('purchases.read')
  @ApiOperation({ summary: 'Liste des achats du bar' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }

  @Get(':id')
  @RequirePermission('purchases.read')
  @ApiOperation({ summary: 'Detail achat avec lignes' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user, id);
  }

  @Post()
  @RequirePermission('purchases.create')
  @ApiOperation({ summary: 'Creer un achat brouillon' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePurchaseDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('purchases.update')
  @ApiOperation({ summary: 'Modifier un achat DRAFT' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdatePurchaseDto) {
    return this.service.update(user, id, dto);
  }

  @Post(':id/items')
  @RequirePermission('purchases.update')
  @ApiOperation({ summary: 'Ajouter une ligne a un achat DRAFT' })
  addItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AddPurchaseItemDto) {
    return this.service.addItem(user, id, dto);
  }

  @Delete(':id/items/:itemId')
  @RequirePermission('purchases.delete')
  @ApiOperation({ summary: 'Supprimer une ligne achat DRAFT' })
  removeItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('itemId') itemId: string) {
    return this.service.removeItem(user, id, itemId);
  }

  @Post(':id/validate')
  @RequirePermission('purchases.validate')
  @ApiOperation({ summary: 'Valider un achat et entrer en stock' })
  validate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.validate(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('purchases.cancel')
  @ApiOperation({ summary: 'Annuler un achat DRAFT' })
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.cancel(user, id);
  }
}

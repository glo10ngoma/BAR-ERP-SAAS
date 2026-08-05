import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AddSaleItemDto } from '../sales/dto/add-sale-item.dto';
import { CreateSaleDto } from '../sales/dto/create-sale.dto';
import { ValidateSaleDto } from '../sales/dto/validate-sale.dto';
import { UpdateSaleItemDto } from '../sales/dto/update-sale-item.dto';
import { resetPosSalesLog, appendPosSalesLog } from './pos-error-log';
import { PosService } from './pos.service';

@ApiTags('pos')
@ApiBearerAuth()
@Controller('pos')
export class PosController {
  constructor(private readonly service: PosService) {}

  @Get()
  @RequirePermission('pos.read')
  @ApiOperation({ summary: 'Etat du point de vente' })
  getStatus() {
    return this.service.getStatus();
  }

  @Get('products')
  @RequirePermission('pos.read')
  @ApiOperation({ summary: 'Produits actifs disponibles au POS avec stock' })
  products(@CurrentUser() user: AuthUser, @Query('categoryId') categoryId?: string) {
    return this.service.products(user, categoryId);
  }

  @Post('sales')
  @RequirePermission('pos.sale.create')
  @ApiOperation({ summary: 'Creer une vente DRAFT POS' })
  createSale(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto) {
    const traceId = `POS-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    resetPosSalesLog(traceId);
    appendPosSalesLog({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE CONTROLLER', params: ['<user>', '<dto>'] });
    return this.service.createSale(user, dto);
  }

  @Post('sales/:id/items')
  @RequirePermission('pos.sale.update')
  @ApiOperation({ summary: 'Ajouter une ligne a une vente DRAFT' })
  addItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AddSaleItemDto) {
    return this.service.addItem(user, id, dto);
  }

  @Delete('sales/:id/items/:itemId')
  @RequirePermission('pos.sale.update')
  @ApiOperation({ summary: 'Supprimer une ligne de vente DRAFT' })
  removeItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('itemId') itemId: string) {
    return this.service.removeItem(user, id, itemId);
  }

  @Patch('sales/:id/items/:itemId')
  @RequirePermission('pos.sale.update')
  @ApiOperation({ summary: 'Modifier la quantite d une ligne de vente DRAFT' })
  updateItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('itemId') itemId: string, @Body() dto: UpdateSaleItemDto) {
    return this.service.updateItem(user, id, itemId, dto);
  }

  @Post('sales/:id/validate')
  @RequirePermission('pos.sale.validate')
  @ApiOperation({ summary: 'Valider une vente et sortir le stock' })
  validate(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ValidateSaleDto) {
    return this.service.validate(user, id, dto);
  }

  @Post('sales/:id/cancel')
  @RequirePermission('pos.sale.cancel')
  @ApiOperation({ summary: 'Annuler une vente DRAFT' })
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.cancel(user, id);
  }

  @Get('sales/:id/ticket')
  @RequirePermission('pos.ticket.read')
  @ApiOperation({ summary: 'Ticket JSON pour impression' })
  ticket(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.ticket(user, id);
  }
}

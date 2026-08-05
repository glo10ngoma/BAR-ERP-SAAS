import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ManualStockDto } from './dto/manual-stock.dto';
import { StockService } from './stock.service';

@ApiTags('stock')
@ApiBearerAuth()
@Controller('stock')
export class StockController {
  constructor(private readonly service: StockService) {}

  @Get()
  @RequirePermission('stock.read')
  @ApiOperation({ summary: 'Etat de stock par site' })
  findAll(@CurrentUser() user: AuthUser, @Query('categoryId') categoryId?: string) {
    return this.service.findAll(user, categoryId);
  }

  @Get('low')
  @RequirePermission('stock.read')
  @ApiOperation({ summary: 'Produits en stock faible ou rupture' })
  low(@CurrentUser() user: AuthUser) {
    return this.service.low(user);
  }

  @Get('movements')
  @RequirePermission('stock.movements.read')
  @ApiOperation({ summary: 'Historique des mouvements de stock' })
  movements(@CurrentUser() user: AuthUser, @Query('productId') productId?: string) {
    return this.service.movements(user, productId);
  }

  @Post('manual-in')
  @RequirePermission('stock.manual_in')
  @ApiOperation({ summary: 'Entree manuelle en stock' })
  manualIn(@CurrentUser() user: AuthUser, @Body() dto: ManualStockDto) {
    return this.service.manualIn(user, dto);
  }

  @Post('manual-out')
  @RequirePermission('stock.manual_out')
  @ApiOperation({ summary: 'Sortie manuelle de stock' })
  manualOut(@CurrentUser() user: AuthUser, @Body() dto: ManualStockDto) {
    return this.service.manualOut(user, dto);
  }

  @Post('adjust')
  @RequirePermission('stock.adjust')
  @ApiOperation({ summary: 'Ajustement de stock vers une quantite finale' })
  adjust(@CurrentUser() user: AuthUser, @Body() dto: AdjustStockDto) {
    return this.service.adjust(user, dto);
  }
}

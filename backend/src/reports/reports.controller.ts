import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('sales')
  @RequirePermission('reports.sales.read')
  @ApiOperation({ summary: 'Rapport ventes sur periode' })
  sales(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.sales(user, from, to);
  }

  @Get('cash')
  @RequirePermission('reports.cash.read')
  @ApiOperation({ summary: 'Rapport caisse sur periode' })
  cash(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.cash(user, from, to);
  }

  @Get('stock-movements')
  @RequirePermission('reports.stock.read')
  @ApiOperation({ summary: 'Rapport mouvements stock sur periode' })
  stockMovements(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.stockMovements(user, from, to);
  }

  @Get('margins')
  @RequirePermission('reports.margins.read')
  @ApiOperation({ summary: 'Rapport marges sur periode' })
  margins(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.margins(user, from, to);
  }
}

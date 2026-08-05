import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('today')
  @RequirePermission('dashboard.read')
  @ApiOperation({ summary: 'Indicateurs dashboard du jour' })
  today(@CurrentUser() user: AuthUser) {
    return this.service.today(user);
  }

  @Get('summary')
  @RequirePermission('dashboard.read')
  @ApiOperation({ summary: 'Synthese dashboard sur periode' })
  summary(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.summary(user, from, to);
  }

  @Get('top-products')
  @RequirePermission('dashboard.read')
  @ApiOperation({ summary: 'Produits les plus vendus sur periode' })
  topProducts(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.topProducts(user, from, to);
  }

  @Get('low-stock')
  @RequirePermission('dashboard.read')
  @ApiOperation({ summary: 'Alertes stock faible' })
  lowStock(@CurrentUser() user: AuthUser) {
    return this.service.lowStock(user);
  }
}

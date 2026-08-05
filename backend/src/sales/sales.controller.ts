import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { SalesService } from './sales.service';

@ApiTags('sales')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly service: SalesService) {}

  @Get()
  @RequirePermission('sales.read')
  @ApiOperation({ summary: 'Liste des ventes du bar' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }

  @Get('daily-summary')
  @RequirePermission('sales.summary.read')
  @ApiOperation({ summary: 'Resume des ventes validees du jour' })
  dailySummary(@CurrentUser() user: AuthUser) {
    return this.service.dailySummary(user);
  }

  @Get(':id')
  @RequirePermission('sales.read')
  @ApiOperation({ summary: 'Detail vente avec lignes' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user, id);
  }
}

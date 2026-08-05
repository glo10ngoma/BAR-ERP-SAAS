import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  @RequirePermission('settings.read')
  @ApiOperation({ summary: 'Parametres etablissement du tenant/site courant' })
  findCurrent(@CurrentUser() user: AuthUser) {
    return this.service.findCurrent(user);
  }

  @Patch()
  @RequirePermission('settings.update')
  @ApiOperation({ summary: 'Modifier les parametres etablissement' })
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.service.update(user, dto);
  }
}

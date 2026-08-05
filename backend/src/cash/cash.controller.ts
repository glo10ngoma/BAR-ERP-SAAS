import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CashService } from './cash.service';
import { CloseCashSessionDto } from './dto/close-cash-session.dto';
import { CreateCashExpenseDto } from './dto/create-cash-expense.dto';
import { OpenCashSessionDto } from './dto/open-cash-session.dto';

@ApiTags('cash')
@ApiBearerAuth()
@Controller('cash')
export class CashController {
  constructor(private readonly service: CashService) {}

  @Get('current-session')
  @RequirePermission('cash.read')
  @ApiOperation({ summary: 'Session caisse ouverte pour utilisateur/site courant' })
  currentSession(@CurrentUser() user: AuthUser) {
    return this.service.currentSession(user);
  }

  @Post('open')
  @RequirePermission('cash.open')
  @ApiOperation({ summary: 'Ouvrir une session de caisse' })
  open(@CurrentUser() user: AuthUser, @Body() dto: OpenCashSessionDto) {
    return this.service.open(user, dto);
  }

  @Post('close')
  @RequirePermission('cash.close')
  @ApiOperation({ summary: 'Fermer la session de caisse ouverte' })
  close(@CurrentUser() user: AuthUser, @Body() dto: CloseCashSessionDto) {
    return this.service.close(user, dto);
  }

  @Get('sessions')
  @RequirePermission('cash.read')
  @ApiOperation({ summary: 'Historique des sessions de caisse' })
  sessions(@CurrentUser() user: AuthUser) {
    return this.service.sessions(user);
  }

  @Get('movements')
  @RequirePermission('cash.movements.read')
  @ApiOperation({ summary: 'Historique des mouvements de caisse' })
  movements(@CurrentUser() user: AuthUser) {
    return this.service.movements(user);
  }

  @Post('expense')
  @RequirePermission('cash.expense.create')
  @ApiOperation({ summary: 'Enregistrer une depense dans la caisse ouverte' })
  expense(@CurrentUser() user: AuthUser, @Body() dto: CreateCashExpenseDto) {
    return this.service.expense(user, dto);
  }
}

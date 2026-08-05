import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { CashRepository } from './cash.repository';
import { CloseCashSessionDto } from './dto/close-cash-session.dto';
import { CreateCashExpenseDto } from './dto/create-cash-expense.dto';
import { OpenCashSessionDto } from './dto/open-cash-session.dto';

@Injectable()
export class CashService {
  constructor(private readonly repository: CashRepository) {}

  currentSession(user: AuthUser) {
    return this.repository.currentSession(user);
  }

  open(user: AuthUser, dto: OpenCashSessionDto) {
    return this.repository.open(user, dto);
  }

  close(user: AuthUser, dto: CloseCashSessionDto) {
    return this.repository.close(user, dto);
  }

  sessions(user: AuthUser) {
    return this.repository.sessions(user);
  }

  movements(user: AuthUser) {
    return this.repository.movements(user);
  }

  expense(user: AuthUser, dto: CreateCashExpenseDto) {
    return this.repository.expense(user, dto);
  }
}

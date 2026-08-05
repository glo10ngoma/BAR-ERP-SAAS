import { Injectable } from '@nestjs/common';

@Injectable()
export class ExpensesService {
  findAll() {
    return {
      module: 'expenses',
      items: [],
      readyForSprint: 1,
    };
  }
}

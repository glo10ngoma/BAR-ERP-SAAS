import { Module } from '@nestjs/common';
import { SalesRepository } from '../sales/sales.repository';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';

@Module({
  controllers: [PosController],
  providers: [PosService, SalesRepository],
})
export class PosModule {}

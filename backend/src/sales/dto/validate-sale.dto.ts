import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, Min } from 'class-validator';

export class ValidateSaleDto {
  @ApiProperty({ enum: ['CASH', 'MOBILE_MONEY', 'CARD', 'OTHER'] })
  @IsIn(['CASH', 'MOBILE_MONEY', 'CARD', 'OTHER'])
  paymentMethod: string;

  @ApiProperty({ example: 10000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountPaid: number;
}

import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { InvoiceEventType } from '../../invoice/invoice-events';

export class FilterInvoiceHistoryDto {
  @ApiPropertyOptional({ enum: InvoiceEventType })
  @IsOptional() @IsEnum(InvoiceEventType) type?: InvoiceEventType;

  @ApiPropertyOptional({ description: 'Earliest event time (ISO 8601)' })
  @IsOptional() @IsDateString() from?: string;

  @ApiPropertyOptional({ description: 'Latest event time (ISO 8601)' })
  @IsOptional() @IsDateString() to?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc', description: 'asc = oldest first' })
  @IsOptional() @IsIn(['asc', 'desc']) sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

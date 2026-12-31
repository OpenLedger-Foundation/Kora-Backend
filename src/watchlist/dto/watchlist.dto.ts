import { IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { InvoiceStatus, RiskTier } from '../../common/types';

export const WATCHLIST_SORT_FIELDS = ['addedAt', 'daysUntilDue', 'discountRate', 'percentFunded'] as const;
export type WatchlistSortField = (typeof WATCHLIST_SORT_FIELDS)[number];

export class AddToWatchlistDto {
  @ApiProperty({ description: 'Invoice to follow' }) @IsString() @IsNotEmpty() invoiceId: string;
  @ApiPropertyOptional({ description: 'Private note' })
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UpdateWatchlistNoteDto {
  @ApiProperty({ description: 'New private note. An empty string clears it.' })
  @IsString() @MaxLength(500) note: string;
}

export class FilterWatchlistDto {
  @ApiPropertyOptional({ enum: InvoiceStatus }) @IsOptional() @IsEnum(InvoiceStatus) status?: InvoiceStatus;
  @ApiPropertyOptional({ enum: RiskTier }) @IsOptional() @IsEnum(RiskTier) riskTier?: RiskTier;

  @ApiPropertyOptional({ enum: WATCHLIST_SORT_FIELDS, default: 'addedAt' })
  @IsOptional() @IsIn(WATCHLIST_SORT_FIELDS) sortBy?: WatchlistSortField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional() @IsIn(['asc', 'desc']) sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

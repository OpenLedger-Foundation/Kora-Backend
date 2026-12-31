import { IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, Matches, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { RiskTier } from '../../common/types';

export const LISTING_SORT_FIELDS = ['askPrice', 'principal', 'yieldPercent', 'createdAt'] as const;
export type ListingSortField = (typeof LISTING_SORT_FIELDS)[number];

export class CreateListingDto {
  @ApiProperty({ description: 'Invoice the position is in' }) @IsString() invoiceId: string;
  @ApiProperty({ description: 'USDC principal to sell' }) @IsNumber() @IsPositive() principal: number;
  @ApiProperty({ description: 'USDC price for the whole listing' }) @IsNumber() @IsPositive() askPrice: number;
}

export class BuyListingDto {
  @ApiProperty({ description: 'Hash of the Stellar transaction paying the seller (64 hex characters)' })
  @Matches(/^[0-9a-fA-F]{64}$/, { message: 'settlementTxHash must be 64 hex characters' })
  settlementTxHash: string;
}

export class BrowseListingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() invoiceId?: string;
  @ApiPropertyOptional({ enum: RiskTier }) @IsOptional() @IsEnum(RiskTier) riskTier?: RiskTier;

  @ApiPropertyOptional({ description: 'Highest ask price (USDC)' })
  @IsOptional() @Type(() => Number) @IsNumber() maxPrice?: number;

  @ApiPropertyOptional({ description: 'Lowest buyer yield (%)' })
  @IsOptional() @Type(() => Number) @IsNumber() minYield?: number;

  @ApiPropertyOptional({ enum: LISTING_SORT_FIELDS, default: 'createdAt' })
  @IsOptional() @IsIn(LISTING_SORT_FIELDS) sortBy?: ListingSortField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional() @IsIn(['asc', 'desc']) sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

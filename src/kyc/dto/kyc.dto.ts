import { IsDateString, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycStatus, KycSubjectType } from '../entities/kyc-record.entity';

/** Statuses a provider may report. */
export const WEBHOOK_STATUSES = [KycStatus.PENDING, KycStatus.APPROVED, KycStatus.REJECTED] as const;
export type KycWebhookStatus = (typeof WEBHOOK_STATUSES)[number];

export class StartKycDto {
  @ApiProperty({ enum: KycSubjectType, description: 'individual = KYC, business = KYB' })
  @IsEnum(KycSubjectType)
  subjectType: KycSubjectType;
}

export class KycWebhookDto {
  @ApiProperty({ description: 'Unique event ID, used to ignore repeated deliveries' })
  @IsString() @IsNotEmpty() @MaxLength(128)
  eventId: string;

  @ApiProperty({ description: 'referenceId returned when verification was started' })
  @IsString() @IsNotEmpty()
  referenceId: string;

  @ApiProperty({ enum: WEBHOOK_STATUSES })
  @IsIn(WEBHOOK_STATUSES)
  status: KycWebhookStatus;

  @ApiProperty({ description: 'When the provider made the decision (ISO 8601)' })
  @IsDateString()
  occurredAt: string;

  @ApiPropertyOptional({ description: 'Why verification was rejected' })
  @IsOptional() @IsString() @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ description: 'When an approval stops being valid (ISO 8601)' })
  @IsOptional() @IsDateString()
  expiresAt?: string;
}

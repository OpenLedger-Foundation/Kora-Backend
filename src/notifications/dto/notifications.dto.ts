import { ArrayUnique, IsArray, IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { NotificationType } from '../entities/notification.entity';

export class FilterNotificationsDto {
  @ApiPropertyOptional({ enum: NotificationType })
  @IsOptional() @IsEnum(NotificationType) type?: NotificationType;

  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'true = only unread' })
  @IsOptional() @IsIn(['true', 'false']) unread?: 'true' | 'false';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class UpdatePreferencesDto {
  @ApiProperty({ enum: NotificationType, isArray: true, description: 'Types to stop receiving' })
  @IsArray() @ArrayUnique() @IsEnum(NotificationType, { each: true })
  mutedTypes: NotificationType[];
}

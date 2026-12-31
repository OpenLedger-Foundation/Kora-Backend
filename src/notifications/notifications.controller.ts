import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, Request, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FilterNotificationsDto, UpdatePreferencesDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @ApiOperation({ summary: 'List my notifications, newest first' })
  @Get()
  list(@Request() req: AuthenticatedRequest, @Query() filters: FilterNotificationsDto) {
    return this.notificationsService.list(req.user.walletAddress, filters);
  }

  @ApiOperation({ summary: 'Count my unread notifications' })
  @Get('unread-count')
  countUnread(@Request() req: AuthenticatedRequest) {
    return this.notificationsService.countUnread(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Get my muted notification types' })
  @Get('preferences')
  getPreferences(@Request() req: AuthenticatedRequest) {
    return this.notificationsService.getPreferences(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Replace my muted notification types' })
  @Put('preferences')
  setPreferences(@Request() req: AuthenticatedRequest, @Body() dto: UpdatePreferencesDto) {
    return this.notificationsService.setPreferences(req.user.walletAddress, dto.mutedTypes);
  }

  @ApiOperation({ summary: 'Mark all my notifications as read' })
  @HttpCode(HttpStatus.OK)
  @Post('read-all')
  markAllRead(@Request() req: AuthenticatedRequest) {
    return this.notificationsService.markAllRead(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Mark a notification as read' })
  @Patch(':id/read')
  markRead(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.notificationsService.markRead(req.user.walletAddress, id);
  }

  @ApiOperation({ summary: 'Delete a notification' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Request() req: AuthenticatedRequest, @Param('id') id: string): void {
    this.notificationsService.remove(req.user.walletAddress, id);
  }
}

import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Request, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AddToWatchlistDto, FilterWatchlistDto, UpdateWatchlistNoteDto } from './dto/watchlist.dto';
import { WatchlistService } from './watchlist.service';

@ApiTags('watchlist')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('watchlist')
export class WatchlistController {
  constructor(private readonly watchlistService: WatchlistService) {}

  @ApiOperation({ summary: 'List watched invoices with live funding progress' })
  @Get()
  list(@Request() req: AuthenticatedRequest, @Query() filters: FilterWatchlistDto) {
    return this.watchlistService.list(req.user.walletAddress, filters);
  }

  @ApiOperation({ summary: 'Totals across watched invoices' })
  @Get('summary')
  summary(@Request() req: AuthenticatedRequest) {
    return this.watchlistService.summary(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Add an invoice to the watchlist' })
  @Post()
  add(@Request() req: AuthenticatedRequest, @Body() dto: AddToWatchlistDto) {
    return this.watchlistService.add(req.user.walletAddress, dto);
  }

  @ApiOperation({ summary: 'Change or clear the private note' })
  @Patch(':invoiceId')
  updateNote(
    @Request() req: AuthenticatedRequest,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: UpdateWatchlistNoteDto,
  ) {
    return this.watchlistService.updateNote(req.user.walletAddress, invoiceId, dto.note);
  }

  @ApiOperation({ summary: 'Remove an invoice from the watchlist' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':invoiceId')
  remove(@Request() req: AuthenticatedRequest, @Param('invoiceId') invoiceId: string): void {
    this.watchlistService.remove(req.user.walletAddress, invoiceId);
  }
}

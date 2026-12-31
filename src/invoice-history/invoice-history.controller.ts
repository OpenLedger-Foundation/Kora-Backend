import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FilterInvoiceHistoryDto } from './dto/invoice-history.dto';
import { InvoiceHistoryService } from './invoice-history.service';

@ApiTags('invoices')
@Controller('invoices/:id/history')
export class InvoiceHistoryController {
  constructor(private readonly historyService: InvoiceHistoryService) {}

  @ApiOperation({ summary: 'List everything that happened to an invoice' })
  @Get()
  history(@Param('id') id: string, @Query() filters: FilterInvoiceHistoryDto) {
    return this.historyService.getHistory(id, filters);
  }

  @ApiOperation({ summary: 'Get when an invoice reached each lifecycle stage' })
  @Get('milestones')
  milestones(@Param('id') id: string) {
    return this.historyService.getMilestones(id);
  }
}

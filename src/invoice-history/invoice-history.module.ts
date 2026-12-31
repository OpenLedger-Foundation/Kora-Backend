import { Module } from '@nestjs/common';
import { InvoiceModule } from '../invoice/invoice.module';
import { InvoiceHistoryController } from './invoice-history.controller';
import { InvoiceHistoryService } from './invoice-history.service';

@Module({
  imports: [InvoiceModule],
  controllers: [InvoiceHistoryController],
  providers: [InvoiceHistoryService],
})
export class InvoiceHistoryModule {}

import { Module } from '@nestjs/common';
import { InvoiceController } from './invoice.controller';
import { InvoiceEvents } from './invoice-events';
import { InvoiceService } from './invoice.service';
import { KycModule } from '../kyc/kyc.module';

@Module({
  imports: [KycModule],
  controllers: [InvoiceController],
  providers: [InvoiceService, InvoiceEvents],
  exports: [InvoiceService, InvoiceEvents],
})
export class InvoiceModule {}

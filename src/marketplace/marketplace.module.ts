import { Module } from '@nestjs/common';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { InvoiceModule } from '../invoice/invoice.module';
import { KycModule } from '../kyc/kyc.module';

@Module({
  imports: [InvoiceModule, KycModule],
  controllers: [MarketplaceController],
  providers: [MarketplaceService],
  exports: [MarketplaceService],
})
export class MarketplaceModule {}

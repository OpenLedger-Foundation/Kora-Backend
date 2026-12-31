import { Module } from '@nestjs/common';
import { InvoiceModule } from '../invoice/invoice.module';
import { KycModule } from '../kyc/kyc.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { SecondaryMarketController } from './secondary-market.controller';
import { SecondaryMarketService } from './secondary-market.service';

@Module({
  imports: [InvoiceModule, MarketplaceModule, KycModule],
  controllers: [SecondaryMarketController],
  providers: [SecondaryMarketService],
})
export class SecondaryMarketModule {}

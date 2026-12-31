import { Module } from '@nestjs/common';
import { InvoiceModule } from '../invoice/invoice.module';
import { WatchlistController } from './watchlist.controller';
import { WatchlistService } from './watchlist.service';

@Module({
  imports: [InvoiceModule],
  controllers: [WatchlistController],
  providers: [WatchlistService],
})
export class WatchlistModule {}

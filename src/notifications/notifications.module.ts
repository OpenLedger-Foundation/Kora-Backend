import { Module } from '@nestjs/common';
import { InvoiceModule } from '../invoice/invoice.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { InvoiceNotificationsListener } from './invoice-notifications.listener';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [InvoiceModule, MarketplaceModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, InvoiceNotificationsListener],
  exports: [NotificationsService],
})
export class NotificationsModule {}

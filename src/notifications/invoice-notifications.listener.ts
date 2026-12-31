import { Injectable } from '@nestjs/common';
import { InvoiceStatus } from '../common/types';
import { InvoiceEvent, InvoiceEvents, InvoiceEventType } from '../invoice/invoice-events';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { NotificationType } from './entities/notification.entity';
import { NotificationsService } from './notifications.service';

/** Turns invoice events into notifications for the issuer and the investors. */
@Injectable()
export class InvoiceNotificationsListener {
  constructor(
    events: InvoiceEvents,
    private readonly marketplaceService: MarketplaceService,
    private readonly notificationsService: NotificationsService,
  ) {
    events.subscribe((event) => this.handle(event));
  }

  private handle(event: InvoiceEvent): void {
    const name = `Invoice ${event.invoiceNumber}`;
    const investors = this.marketplaceService.getInvestors(event.invoiceId);

    switch (event.type) {
      case InvoiceEventType.FUNDED:
        this.send([event.issuerWallet], event, NotificationType.INVOICE_FUNDED,
          `${name} received ${event.amount} USDC`);
        if (event.status === InvoiceStatus.FULLY_FUNDED) {
          // The position behind this event is not saved yet, so add its investor explicitly
          const latest = event.investorWallet ? [event.investorWallet] : [];
          this.send([event.issuerWallet, ...investors, ...latest], event,
            NotificationType.INVOICE_FULLY_FUNDED, `${name} is fully funded`);
        }
        break;
      case InvoiceEventType.REPAID:
        this.send(investors, event, NotificationType.INVOICE_REPAID, `${name} has been repaid`);
        break;
      case InvoiceEventType.DEFAULTED:
        this.send([event.issuerWallet, ...investors], event, NotificationType.INVOICE_DEFAULTED,
          `${name} has been marked as defaulted`);
        break;
    }
  }

  private send(wallets: string[], event: InvoiceEvent, type: NotificationType, message: string): void {
    for (const wallet of new Set(wallets)) {
      this.notificationsService.notify(wallet, { type, message, invoiceId: event.invoiceId });
    }
  }
}

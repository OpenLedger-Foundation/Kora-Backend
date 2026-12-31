import { NotFoundException } from '@nestjs/common';
import { InvoiceCategory } from '../common/types';
import { InvoiceEvents } from '../invoice/invoice-events';
import { InvoiceService } from '../invoice/invoice.service';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { SecondaryMarketService } from '../secondary-market/secondary-market.service';
import { NotificationType } from './entities/notification.entity';
import { InvoiceNotificationsListener } from './invoice-notifications.listener';
import { MAX_NOTIFICATIONS, NotificationsService } from './notifications.service';

const WALLET = 'GWALLET';

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(() => {
    service = new NotificationsService();
  });

  const notify = (message = 'Hi', type = NotificationType.INVOICE_FUNDED) =>
    service.notify(WALLET, { type, message, invoiceId: 'inv' });

  it('lists newest first, per wallet', () => {
    notify('first');
    notify('second');
    expect(service.list(WALLET).data.map((n) => n.message)).toEqual(['second', 'first']);
    expect(service.list('GOTHER').total).toBe(0);
  });

  it('tracks read state', () => {
    notify('a');
    notify('b', NotificationType.INVOICE_REPAID);
    const [latest] = service.list(WALLET).data;
    const { readAt } = service.markRead(WALLET, latest.id);
    expect(service.markRead(WALLET, latest.id).readAt).toBe(readAt);

    expect(service.countUnread(WALLET)).toEqual({ unread: 1 });
    expect(service.list(WALLET, { unread: 'true' }).data[0].message).toBe('a');
    expect(service.list(WALLET, { type: NotificationType.INVOICE_REPAID }).total).toBe(1);
    expect(service.markAllRead(WALLET)).toEqual({ updated: 1 });
    expect(service.countUnread(WALLET)).toEqual({ unread: 0 });
  });

  it("does not touch another wallet's notifications", () => {
    notify();
    const [{ id }] = service.list(WALLET).data;
    expect(() => service.markRead('GOTHER', id)).toThrow(NotFoundException);
    expect(() => service.remove('GOTHER', id)).toThrow(NotFoundException);
    service.remove(WALLET, id);
    expect(service.list(WALLET).total).toBe(0);
  });

  it('drops the oldest notifications beyond the limit', () => {
    for (let n = 0; n <= MAX_NOTIFICATIONS; n++) notify(String(n));
    expect(service.list(WALLET).total).toBe(MAX_NOTIFICATIONS);
    expect(service.list(WALLET).data[0].message).toBe(String(MAX_NOTIFICATIONS));
  });

  it('skips muted types until they are unmuted', () => {
    service.setPreferences(WALLET, [NotificationType.INVOICE_FUNDED]);
    notify();
    expect(service.list(WALLET).total).toBe(0);
    service.setPreferences(WALLET, []);
    notify();
    expect(service.list(WALLET).total).toBe(1);
  });

  describe('triggers', () => {
    let invoices: InvoiceService;
    let marketplace: MarketplaceService;
    let secondary: SecondaryMarketService;
    let sme: string, alice: string, bob: string, invoiceId: string;

    beforeEach(() => {
      const events = new InvoiceEvents();
      invoices = new InvoiceService(events);
      marketplace = new MarketplaceService(invoices);
      secondary = new SecondaryMarketService(invoices, marketplace, service);
      new InvoiceNotificationsListener(events, marketplace, service);
      // Positions live at module level, so each test uses its own wallets
      [sme, alice, bob] = [1, 2, 3].map(() => crypto.randomUUID());
      invoiceId = invoices.create(sme, {
        invoiceNumber: 'INV-7', issuerName: 'A', debtorName: 'B', debtorAddress: 'C', amount: 1_000,
        currency: 'USD', issueDate: '2026-01-01', dueDate: '2099-01-01', description: 'D',
        category: InvoiceCategory.GOODS, jurisdiction: 'NG', discountRate: 10, minimumInvestment: 1,
      }).id;
      invoices.recordMint({ invoiceId, pdfCid: 'p', metadataCid: 'm', tokenId: 't' });
      marketplace.fund(alice, { invoiceId, amount: 400 });
    });

    const types = (wallet: string) => service.list(wallet).data.map((n) => n.type).reverse();

    it('follows an invoice from funding to repayment', () => {
      expect(service.list(sme).data[0].message).toBe('Invoice INV-7 received 400 USDC');
      expect(types(alice)).toEqual([]);

      marketplace.fund(bob, { invoiceId, amount: 500 });
      invoices.repay(invoiceId, sme);
      expect(types(sme)).toEqual(['invoice_funded', 'invoice_funded', 'invoice_fully_funded']);
      expect(types(alice)).toEqual(['invoice_fully_funded', 'invoice_repaid']);
      expect(types(bob)).toEqual(['invoice_fully_funded', 'invoice_repaid']);
    });

    it('tells the issuer and investors about a default', () => {
      invoices.markDefaulted(invoiceId);
      expect(types(sme)).toContain('invoice_defaulted');
      expect(types(alice)).toEqual(['invoice_defaulted']);
      expect(types(bob)).toEqual([]);
    });

    it('covers a rejected and then confirmed sale', () => {
      const { id } = secondary.createListing(alice, { invoiceId, principal: 400, askPrice: 390 });
      const payment = { settlementTxHash: 'a'.repeat(64) };
      secondary.buy(id, bob, payment);
      secondary.reject(id, alice);
      secondary.buy(id, bob, payment);
      secondary.confirm(id, alice);

      expect(types(alice)).toEqual(['sale_payment_reported', 'sale_payment_reported']);
      expect(types(bob)).toEqual(['sale_rejected', 'sale_confirmed']);
      expect(service.list(bob).data[0].listingId).toBe(id);

      // The buyer now holds the position, so only they hear about it
      invoices.markDefaulted(invoiceId);
      expect(types(bob)).toContain('invoice_defaulted');
      expect(types(alice)).not.toContain('invoice_defaulted');
    });
  });
});

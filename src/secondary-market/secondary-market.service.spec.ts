import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InvoiceCategory } from '../common/types';
import { InvoiceService } from '../invoice/invoice.service';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { ListingStatus } from './entities/position-listing.entity';
import { SecondaryMarketService } from './secondary-market.service';

const SME = 'GSME';
const HASH = 'a'.repeat(64);

describe('SecondaryMarketService', () => {
  let invoices: InvoiceService;
  let marketplace: MarketplaceService;
  let service: SecondaryMarketService;
  let seller: string;
  let buyer: string;
  let invoiceId: string;

  beforeEach(() => {
    invoices = new InvoiceService();
    marketplace = new MarketplaceService(invoices);
    service = new SecondaryMarketService(invoices, marketplace);
    // Positions live at module level, so each test uses its own wallets
    seller = crypto.randomUUID();
    buyer = crypto.randomUUID();
    invoiceId = seedFunded();
  });

  function seedFunded(amount = 10_000): string {
    const invoice = invoices.create(SME, {
      invoiceNumber: 'INV-1', issuerName: 'A', debtorName: 'B', debtorAddress: 'C', amount,
      currency: 'USD', issueDate: '2026-01-01', dueDate: '2099-01-01', description: 'D',
      category: InvoiceCategory.GOODS, jurisdiction: 'NG', discountRate: 10, minimumInvestment: 1,
    });
    invoices.recordMint({ invoiceId: invoice.id, pdfCid: 'p', metadataCid: 'm', tokenId: 't' });
    marketplace.fund(seller, { invoiceId: invoice.id, amount: 1_000 });
    return invoice.id;
  }

  const list = (principal = 1_000, askPrice = 1_000) =>
    service.createListing(seller, { invoiceId, principal, askPrice });

  describe('createListing()', () => {
    it('counts existing listings against the position', () => {
      list(600);
      expect(() => list(500)).toThrow(BadRequestException);
      expect(list(400).status).toBe(ListingStatus.OPEN);
    });

    it('frees principal when a listing is cancelled', () => {
      service.cancel(list().id, seller);
      expect(list().status).toBe(ListingStatus.OPEN);
    });

    it('refuses wallets without a position and defaulted invoices', () => {
      expect(() => service.createListing(buyer, { invoiceId, principal: 1, askPrice: 1 })).toThrow(BadRequestException);
      invoices.markDefaulted(invoiceId);
      expect(() => list()).toThrow(BadRequestException);
    });
  });

  describe('browse()', () => {
    it('computes payout and yield from the ask price', () => {
      list(1_000, 1_000);
      const [view] = service.browse({}).data;
      expect(view.expectedPayout).toBeCloseTo(1_100);
      expect(view.yieldPercent).toBeCloseTo(10);
    });

    it('filters and sorts', () => {
      list(100, 105);
      list(100, 90);
      list(100, 100);
      const prices = (filters = {}) => service.browse(filters).data.map((l) => l.askPrice);
      expect(prices({ sortBy: 'askPrice', sortOrder: 'asc' })).toEqual([90, 100, 105]);
      expect(prices({ sortBy: 'yieldPercent' })).toEqual([90, 100, 105]);
      expect(prices({ maxPrice: 95 })).toEqual([90]);
      expect(prices({ minYield: 15 })).toEqual([90]);
      expect(prices({ invoiceId: 'other' })).toEqual([]);
    });

    it('hides listings once the invoice is repaid or defaulted', () => {
      list();
      invoices.markDefaulted(invoiceId);
      expect(service.browse({}).total).toBe(0);
    });
  });

  describe('settlement', () => {
    it('moves the position only after the seller confirms', () => {
      const { id } = list(400, 390);
      expect(service.buy(id, buyer, { settlementTxHash: HASH }).status).toBe(ListingStatus.PENDING_SETTLEMENT);
      expect(marketplace.getPositionAmount(buyer, invoiceId)).toBe(0);

      expect(service.confirm(id, seller).status).toBe(ListingStatus.SOLD);
      expect(marketplace.getPositionAmount(seller, invoiceId)).toBe(600);
      expect(marketplace.getPositionAmount(buyer, invoiceId)).toBe(400);
    });

    it('removes a fully sold position from the seller', () => {
      const { id } = list();
      service.buy(id, buyer, { settlementTxHash: HASH });
      service.confirm(id, seller);
      expect(marketplace.getPositions(seller)).toHaveLength(0);
      expect(marketplace.getPositions(buyer)).toHaveLength(1);
    });

    it('reopens the listing when the seller rejects the payment', () => {
      const { id } = list();
      service.buy(id, buyer, { settlementTxHash: HASH });
      const reopened = service.reject(id, seller);
      expect(reopened.status).toBe(ListingStatus.OPEN);
      expect(reopened.buyerWallet).toBeUndefined();
    });

    it('refuses a transaction hash already used, whatever its case', () => {
      const [first, second] = [list(100), list(100)];
      service.buy(first.id, buyer, { settlementTxHash: HASH });
      expect(() => service.buy(second.id, buyer, { settlementTxHash: HASH.toUpperCase() })).toThrow(ConflictException);
    });

    it('enforces who can act and when', () => {
      const { id } = list();
      expect(() => service.buy(id, seller, { settlementTxHash: HASH })).toThrow(BadRequestException);
      expect(() => service.confirm(id, seller)).toThrow(ConflictException);
      service.buy(id, buyer, { settlementTxHash: HASH });
      expect(() => service.confirm(id, buyer)).toThrow(ForbiddenException);
      expect(() => service.cancel(id, seller)).toThrow(ConflictException);
      expect(() => service.getListing('nope')).toThrow(NotFoundException);
    });
  });

  it('findByWallet() separates sales from purchases', () => {
    const { id } = list();
    service.buy(id, buyer, { settlementTxHash: HASH });
    expect(service.findByWallet(seller)).toMatchObject({ selling: [{ id }], buying: [] });
    expect(service.findByWallet(buyer)).toMatchObject({ selling: [], buying: [{ id }] });
  });
});

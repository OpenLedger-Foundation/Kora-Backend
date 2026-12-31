import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { InvoiceCategory, InvoiceStatus, RiskTier } from '../common/types';
import { InvoiceNotFoundException } from '../common/exceptions/invoice-not-found.exception';
import { InvoiceService } from '../invoice/invoice.service';
import { MAX_WATCHLIST_SIZE, WatchlistService } from './watchlist.service';

const WALLET = 'GINVESTOR';
const SME = 'GSME';

describe('WatchlistService', () => {
  let invoices: InvoiceService;
  let service: WatchlistService;

  beforeEach(() => {
    invoices = new InvoiceService();
    service = new WatchlistService(invoices);
  });

  function seed({ amount = 1_000, discountRate = 10, dueInDays = 60, listed = true } = {}): string {
    const { id } = invoices.create(SME, {
      invoiceNumber: 'INV-1', issuerName: 'A', debtorName: 'B', debtorAddress: 'C', amount,
      currency: 'USD', issueDate: '2026-01-01', description: 'D', category: InvoiceCategory.GOODS,
      dueDate: new Date(Date.now() + dueInDays * 24 * 60 * 60 * 1000).toISOString(),
      jurisdiction: 'NG', discountRate, minimumInvestment: 1,
    });
    if (listed) invoices.recordMint({ invoiceId: id, pdfCid: 'p', metadataCid: 'm', tokenId: 't' });
    return id;
  }

  const ids = (filters = {}) => service.list(WALLET, filters).data.map((i) => i.invoiceId);

  it('adds and removes invoices per wallet', () => {
    const invoiceId = seed();
    service.add(WALLET, { invoiceId, note: 'Good yield' });
    expect(service.list(WALLET).data[0].note).toBe('Good yield');
    expect(service.list('GOTHER').total).toBe(0);

    service.remove(WALLET, invoiceId);
    expect(ids()).toEqual([]);
    expect(() => service.remove(WALLET, invoiceId)).toThrow(NotFoundException);
  });

  it('refuses duplicates and unknown invoices', () => {
    const invoiceId = seed();
    service.add(WALLET, { invoiceId });
    expect(() => service.add(WALLET, { invoiceId })).toThrow(ConflictException);
    expect(() => service.add(WALLET, { invoiceId: 'nope' })).toThrow(InvoiceNotFoundException);
  });

  it('caps the watchlist size', () => {
    for (let n = 0; n < MAX_WATCHLIST_SIZE; n++) service.add(WALLET, { invoiceId: seed() });
    expect(() => service.add(WALLET, { invoiceId: seed() })).toThrow(BadRequestException);
  });

  it('reflects funding that happens after adding', () => {
    const invoiceId = seed();
    service.add(WALLET, { invoiceId });
    invoices.updateFunding(invoiceId, 450);

    const [item] = service.list(WALLET).data;
    expect(item.remainingAmount).toBeCloseTo(450);
    expect(item.percentFunded).toBeCloseTo(50);
    expect(item.daysUntilDue).toBe(60);
    expect(item.statusChanged).toBe(true);
  });

  it('skips invoices their issuer has deleted', () => {
    const invoiceId = seed({ listed: false });
    service.add(WALLET, { invoiceId });
    invoices.delete(invoiceId, SME);
    expect(ids()).toEqual([]);
  });

  it('filters, sorts and paginates', () => {
    const low = seed({ discountRate: 5, dueInDays: 90 });
    const high = seed({ discountRate: 25, dueInDays: 10 });
    [low, high].forEach((invoiceId) => service.add(WALLET, { invoiceId }));

    expect(ids({ riskTier: RiskTier.HIGH })).toEqual([high]);
    expect(ids({ status: InvoiceStatus.REPAID })).toEqual([]);
    expect(ids({ sortBy: 'discountRate' })).toEqual([high, low]);
    expect(ids({ sortBy: 'daysUntilDue', sortOrder: 'desc' })).toEqual([low, high]);
    expect(ids({ sortBy: 'discountRate', limit: 1, page: 2 })).toEqual([low]);
  });

  it('updates and clears notes', () => {
    const invoiceId = seed();
    service.add(WALLET, { invoiceId });
    expect(service.updateNote(WALLET, invoiceId, 'Check debtor').note).toBe('Check debtor');
    expect(service.updateNote(WALLET, invoiceId, '').note).toBeUndefined();
  });

  it('summarises the watchlist', () => {
    expect(service.summary(WALLET)).toMatchObject({ total: 0, averageDiscountRate: 0 });

    const open = seed({ discountRate: 10, dueInDays: 5 });
    const defaulted = seed({ discountRate: 20, dueInDays: 5 });
    [open, defaulted].forEach((invoiceId) => service.add(WALLET, { invoiceId }));
    invoices.markDefaulted(defaulted);

    expect(service.summary(WALLET)).toEqual({
      total: 2, openForFunding: 1, remainingToFund: 900, averageDiscountRate: 15, dueSoon: 1, statusChanged: 1,
    });
  });
});

import { InvoiceNotFoundException } from '../common/exceptions/invoice-not-found.exception';
import { InvoiceCategory, InvoiceStatus } from '../common/types';
import { InvoiceEvents, InvoiceEventType } from '../invoice/invoice-events';
import { InvoiceService } from '../invoice/invoice.service';
import { InvoiceHistoryService } from './invoice-history.service';

const SME = 'GSME';
const T0 = new Date('2026-01-01T00:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('InvoiceHistoryService', () => {
  let events: InvoiceEvents;
  let invoices: InvoiceService;
  let service: InvoiceHistoryService;
  let id: string;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(T0);
    events = new InvoiceEvents();
    invoices = new InvoiceService(events);
    service = new InvoiceHistoryService(invoices, events);
    id = invoices.create(SME, {
      invoiceNumber: 'INV-1', issuerName: 'A', debtorName: 'B', debtorAddress: 'C', amount: 1_000,
      currency: 'USD', issueDate: '2026-01-01', dueDate: '2099-01-01', description: 'D',
      category: InvoiceCategory.GOODS, jurisdiction: 'NG', discountRate: 10, minimumInvestment: 1,
    }).id;
  });

  afterEach(() => jest.useRealTimers());

  const list = () => invoices.recordMint({ invoiceId: id, pdfCid: 'p', metadataCid: 'm', tokenId: 't' });
  const types = (filters = {}) => service.getHistory(id, filters).data.map((e) => e.type);

  it('records the full lifecycle in order', () => {
    invoices.update(id, SME, { description: 'New', currency: 'USD' });
    list();
    invoices.updateFunding(id, 900, 'GINVESTOR');
    invoices.repay(id, SME);

    expect(types()).toEqual(['created', 'updated', 'listed', 'funded', 'repaid']);
    expect(service.getHistory(id).data[1].changedFields).toEqual(['description']);
    expect(types({ sortOrder: 'desc', limit: 1 })).toEqual(['repaid']);
  });

  it('records the credited amount without exposing the investor', () => {
    list();
    invoices.updateFunding(id, 5_000, 'GINVESTOR');
    invoices.updateFunding(id, 10, 'GINVESTOR'); // nothing left to fund

    const { data } = service.getHistory(id, { type: InvoiceEventType.FUNDED });
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ amount: 900, status: InvoiceStatus.FULLY_FUNDED });
    expect(JSON.stringify(data)).not.toContain('GINVESTOR');
  });

  it('ignores updates that change nothing', () => {
    invoices.update(id, SME, { description: 'D' });
    expect(types()).toEqual(['created']);
  });

  it('filters by date', () => {
    jest.setSystemTime(T0 + 2 * DAY);
    list();
    expect(types({ from: '2026-01-02T00:00:00Z' })).toEqual(['listed']);
    expect(types({ to: '2026-01-02T00:00:00Z' })).toEqual(['created']);
  });

  it('derives milestones', () => {
    expect(service.getMilestones(id)).toMatchObject({ listedAt: null, daysToFund: null, fundingCount: 0 });
    list();
    jest.setSystemTime(T0 + DAY);
    invoices.updateFunding(id, 400);
    jest.setSystemTime(T0 + 3 * DAY);
    invoices.updateFunding(id, 500);
    invoices.markDefaulted(id);

    expect(service.getMilestones(id)).toMatchObject({
      status: InvoiceStatus.DEFAULTED,
      firstFundedAt: new Date(T0 + DAY),
      fullyFundedAt: new Date(T0 + 3 * DAY),
      settledAt: new Date(T0 + 3 * DAY),
      fundingCount: 2,
      daysToFund: 3,
    });
  });

  it('throws once the invoice is deleted', () => {
    invoices.delete(id, SME);
    expect(() => service.getHistory(id)).toThrow(InvoiceNotFoundException);
  });

  it('keeps invoice changes working when a handler fails', () => {
    jest.spyOn((events as any).logger, 'error').mockImplementation(); // private logger, silenced here
    events.subscribe(() => { throw new Error('boom'); });
    expect(list().status).toBe(InvoiceStatus.LISTED);
    expect(types()).toEqual(['created', 'listed']);
  });
});

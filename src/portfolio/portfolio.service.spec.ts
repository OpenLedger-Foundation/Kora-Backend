import { InvoiceCategory } from '../common/types';
import { InvoiceService } from '../invoice/invoice.service';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { holdingsToCsv } from './holdings-csv';
import { PortfolioService } from './portfolio.service';

const SME = 'GSME';

describe('PortfolioService', () => {
  let invoices: InvoiceService;
  let marketplace: MarketplaceService;
  let service: PortfolioService;
  let wallet: string;

  beforeEach(() => {
    invoices = new InvoiceService();
    marketplace = new MarketplaceService(invoices);
    service = new PortfolioService(marketplace);
    wallet = crypto.randomUUID(); // positions live at module level
  });

  function invest(principal: number, overrides = {}): string {
    const { id, financingAmount } = invoices.create(SME, {
      invoiceNumber: 'INV-1', issuerName: 'Acme', debtorName: 'B', debtorAddress: 'C', amount: 1_000,
      currency: 'USD', issueDate: '2026-01-01', dueDate: '2099-01-15', description: 'D',
      category: InvoiceCategory.GOODS, jurisdiction: 'NG', discountRate: 10, minimumInvestment: 1,
      ...overrides,
    });
    invoices.recordMint({ invoiceId: id, pdfCid: 'p', metadataCid: 'm', tokenId: 't' });
    marketplace.fund(wallet, { invoiceId: id, amount: principal });
    marketplace.fund('GOTHER', { invoiceId: id, amount: financingAmount - principal });
    return id;
  }

  it('returns zeros for an empty portfolio', () => {
    expect(service.getSummary(wallet)).toEqual({
      holdings: 0, totalPrincipal: 0, activePrincipal: 0, repaidPrincipal: 0, defaultedPrincipal: 0,
      expectedYield: 0, earnedYield: 0, averageRate: 0, defaultRate: 0, overdue: 0,
    });
    expect(service.getAllocation(wallet).byRiskTier).toEqual([]);
    expect(service.getConcentrationWarnings(wallet)).toEqual([]);
    expect(service.getMaturitySchedule(wallet)).toEqual([]);
  });

  it('summarises active, repaid and defaulted holdings', () => {
    invest(300, { discountRate: 10 });
    invest(100, { discountRate: 6, dueDate: '2020-01-01' });
    invoices.repay(invest(300), SME);
    invoices.markDefaulted(invest(100));

    const summary = service.getSummary(wallet);
    expect(summary).toMatchObject({
      holdings: 4, totalPrincipal: 800, activePrincipal: 400, repaidPrincipal: 300,
      defaultedPrincipal: 100, overdue: 1,
    });
    expect(summary.expectedYield).toBeCloseTo(36);
    expect(summary.earnedYield).toBeCloseTo(30);
    expect(summary.averageRate).toBeCloseTo(9);
    expect(summary.defaultRate).toBeCloseTo(25);
  });

  it('allocates only active principal, largest first', () => {
    invest(100, { category: InvoiceCategory.ENERGY });
    invest(300, { jurisdiction: 'KE' });
    invoices.markDefaulted(invest(500));

    const { byCategory, byJurisdiction } = service.getAllocation(wallet);
    expect(byCategory).toEqual([
      { name: 'goods', principal: 300, percent: 75 },
      { name: 'energy', principal: 100, percent: 25 },
    ]);
    expect(byJurisdiction.map((s) => s.name)).toEqual(['KE', 'NG']);
  });

  it('warns only above the thresholds', () => {
    const ids = ['NG', 'NG', 'KE', 'GH'].map((jurisdiction) => invest(100, { jurisdiction }));
    expect(service.getConcentrationWarnings(wallet)).toEqual([]); // exactly 25% and 50%

    marketplace.transferPosition(wallet, 'GOTHER', ids[3], 100);
    const warnings = service.getConcentrationWarnings(wallet);
    expect(warnings.filter((w) => w.kind === 'invoice')).toHaveLength(3);
    expect(warnings.filter((w) => w.kind === 'jurisdiction').map((w) => w.name)).toEqual(['NG']);
  });

  it('groups payouts by due month in order', () => {
    invest(100, { dueDate: '2099-03-01' });
    invest(100, { dueDate: '2099-01-01' });
    invest(200, { dueDate: '2099-01-31' });

    const schedule = service.getMaturitySchedule(wallet);
    expect(schedule.map((b) => b.month)).toEqual(['2099-01', '2099-03']);
    expect(schedule[0]).toMatchObject({ holdings: 2, principal: 300 });
    expect(schedule[0].expectedPayout).toBeCloseTo(330);
  });

  it('keeps holdings with a due date that cannot be parsed', () => {
    invest(100, { dueDate: '20990131' });
    invest(100);
    expect(service.getMaturitySchedule(wallet).map((b) => b.month)).toEqual(['2099-01', 'unknown']);
  });

  it('escapes CSV and neutralises formulas', () => {
    invest(100, { issuerName: 'Smith, "Bob"', invoiceNumber: '=HYPERLINK("x")' });
    const [header, row] = holdingsToCsv(service.getHoldings(wallet)).split('\r\n');
    expect(header).toContain('invoiceId,invoiceNumber,issuerName');
    expect(row).toContain('"Smith, ""Bob"""');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

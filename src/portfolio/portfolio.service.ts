import { Injectable } from '@nestjs/common';
import { InvoiceStatus } from '../common/types';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { AllocationSlice, Holding, HoldingState, PortfolioAllocation, PortfolioSummary } from './portfolio.types';

const DAY_MS = 24 * 60 * 60 * 1000;

function sum<T>(items: T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}

function percent(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}

@Injectable()
export class PortfolioService {
  constructor(private readonly marketplaceService: MarketplaceService) {}

  getHoldings(wallet: string): Holding[] {
    return this.marketplaceService.getPositions(wallet).map(({ invoice, invested, expectedYield }) => ({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      issuerName: invoice.issuerName,
      category: invoice.category,
      jurisdiction: invoice.jurisdiction,
      riskTier: invoice.riskTier,
      invoiceStatus: invoice.status,
      state: this.toState(invoice.status),
      principal: invested,
      discountRate: invoice.discountRate,
      expectedYield,
      dueDate: invoice.dueDate,
      daysUntilDue: Math.ceil((new Date(invoice.dueDate).getTime() - Date.now()) / DAY_MS),
    }));
  }

  getSummary(wallet: string): PortfolioSummary {
    const holdings = this.getHoldings(wallet);
    const inState = (state: HoldingState) => holdings.filter((h) => h.state === state);
    const [active, repaid, defaulted] = [
      inState(HoldingState.ACTIVE),
      inState(HoldingState.REPAID),
      inState(HoldingState.DEFAULTED),
    ];
    const activePrincipal = sum(active, (h) => h.principal);
    const repaidPrincipal = sum(repaid, (h) => h.principal);
    const defaultedPrincipal = sum(defaulted, (h) => h.principal);

    return {
      holdings: holdings.length,
      totalPrincipal: activePrincipal + repaidPrincipal + defaultedPrincipal,
      activePrincipal,
      repaidPrincipal,
      defaultedPrincipal,
      expectedYield: sum(active, (h) => h.expectedYield),
      earnedYield: sum(repaid, (h) => h.expectedYield),
      averageRate: activePrincipal
        ? sum(active, (h) => h.principal * h.discountRate) / activePrincipal
        : 0,
      defaultRate: percent(defaultedPrincipal, repaidPrincipal + defaultedPrincipal),
      overdue: active.filter((h) => h.daysUntilDue < 0).length,
    };
  }

  getAllocation(wallet: string): PortfolioAllocation {
    const active = this.getActiveHoldings(wallet);
    return {
      byRiskTier: this.slice(active, (h) => h.riskTier),
      byCategory: this.slice(active, (h) => h.category),
      byJurisdiction: this.slice(active, (h) => h.jurisdiction),
    };
  }

  private getActiveHoldings(wallet: string): Holding[] {
    return this.getHoldings(wallet).filter((h) => h.state === HoldingState.ACTIVE);
  }

  private slice(holdings: Holding[], nameOf: (holding: Holding) => string): AllocationSlice[] {
    const total = sum(holdings, (h) => h.principal);
    const totals = new Map<string, number>();
    for (const holding of holdings) {
      const name = nameOf(holding);
      totals.set(name, (totals.get(name) ?? 0) + holding.principal);
    }
    return [...totals.entries()]
      .map(([name, principal]) => ({ name, principal, percent: percent(principal, total) }))
      .sort((a, b) => b.principal - a.principal);
  }

  private toState(status: InvoiceStatus): HoldingState {
    if (status === InvoiceStatus.REPAID) return HoldingState.REPAID;
    if (status === InvoiceStatus.DEFAULTED) return HoldingState.DEFAULTED;
    return HoldingState.ACTIVE;
  }
}

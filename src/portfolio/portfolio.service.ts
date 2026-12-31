import { Injectable } from '@nestjs/common';
import { InvoiceStatus } from '../common/types';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { Holding, HoldingState } from './portfolio.types';

const DAY_MS = 24 * 60 * 60 * 1000;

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

  private toState(status: InvoiceStatus): HoldingState {
    if (status === InvoiceStatus.REPAID) return HoldingState.REPAID;
    if (status === InvoiceStatus.DEFAULTED) return HoldingState.DEFAULTED;
    return HoldingState.ACTIVE;
  }
}

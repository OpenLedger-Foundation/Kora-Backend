import { InvoiceCategory, InvoiceStatus, RiskTier } from '../common/types';

export enum HoldingState {
  ACTIVE = 'active',
  REPAID = 'repaid',
  DEFAULTED = 'defaulted',
}

/** An investor's position in one invoice. Amounts are in USDC. */
export interface Holding {
  invoiceId: string;
  invoiceNumber: string;
  issuerName: string;
  category: InvoiceCategory;
  jurisdiction: string;
  riskTier: RiskTier;
  invoiceStatus: InvoiceStatus;
  state: HoldingState;
  principal: number;
  discountRate: number;
  expectedYield: number;
  dueDate: string;
  /** Whole days until the due date, negative once overdue. */
  daysUntilDue: number;
}

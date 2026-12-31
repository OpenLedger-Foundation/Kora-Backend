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

export interface PortfolioSummary {
  holdings: number;
  totalPrincipal: number;
  activePrincipal: number;
  repaidPrincipal: number;
  defaultedPrincipal: number;
  /** Yield still to come from active holdings. */
  expectedYield: number;
  /** Yield from repaid holdings. */
  earnedYield: number;
  /** Average rate of active holdings, weighted by principal, in %. */
  averageRate: number;
  /** Share of settled principal that defaulted, in %. */
  defaultRate: number;
  /** Active holdings past their due date. */
  overdue: number;
}

export interface AllocationSlice {
  name: string;
  principal: number;
  /** Share of active principal, in %. */
  percent: number;
}

/** How active principal is spread, largest slice first. */
export interface PortfolioAllocation {
  byRiskTier: AllocationSlice[];
  byCategory: AllocationSlice[];
  byJurisdiction: AllocationSlice[];
}

export interface ConcentrationWarning {
  kind: 'invoice' | 'jurisdiction';
  name: string;
  percent: number;
  /** The share, in %, above which this warning appears. */
  threshold: number;
}

/** Active holdings falling due in one calendar month (UTC). */
export interface MaturityBucket {
  month: string; // YYYY-MM, or 'unknown' if the due date cannot be parsed
  holdings: number;
  principal: number;
  expectedPayout: number;
}

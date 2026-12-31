import { InvoiceStatus } from '../../common/types';
import { InvoiceEventType } from '../../invoice/invoice-events';

/**
 * One step in the life of an invoice. History is public, so investor wallets
 * are deliberately left out.
 */
export class InvoiceHistoryEntry {
  id: string;
  type: InvoiceEventType;
  status: InvoiceStatus;    // Status after the change
  amount?: number;          // USDC credited by a funding
  changedFields?: string[]; // Fields changed by an update
  occurredAt: Date;
}

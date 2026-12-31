import { InvoiceStatus } from '../../common/types';

/** An invoice an investor is following. */
export class WatchlistEntry {
  invoiceId: string;
  note?: string;
  statusWhenAdded: InvoiceStatus; // Lets clients show what changed since
  addedAt: Date;
  updatedAt: Date;
}

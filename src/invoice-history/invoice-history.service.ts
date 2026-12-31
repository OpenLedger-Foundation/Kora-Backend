import { Injectable } from '@nestjs/common';
import { InvoiceStatus, PaginatedResult, paginate } from '../common/types';
import { InvoiceEvent, InvoiceEvents, InvoiceEventType } from '../invoice/invoice-events';
import { InvoiceService } from '../invoice/invoice.service';
import { FilterInvoiceHistoryDto } from './dto/invoice-history.dto';
import { InvoiceHistoryEntry } from './entities/invoice-history-entry.entity';

const DAY_MS = 24 * 60 * 60 * 1000;

/** When an invoice reached each stage. Stages not reached yet are null. */
export interface InvoiceMilestones {
  invoiceId: string;
  status: InvoiceStatus;
  createdAt: Date;
  listedAt: Date | null;
  firstFundedAt: Date | null;
  fullyFundedAt: Date | null;
  settledAt: Date | null; // Repaid or defaulted
  fundingCount: number;
  /** Days from listing to fully funded. */
  daysToFund: number | null;
}

@Injectable()
export class InvoiceHistoryService {
  // In-memory store (invoiceId → entries, oldest first) — replace with DB in production
  private readonly history = new Map<string, InvoiceHistoryEntry[]>();

  constructor(
    private readonly invoiceService: InvoiceService,
    events: InvoiceEvents,
  ) {
    events.subscribe((event) => this.record(event));
  }

  getHistory(invoiceId: string, filters: FilterInvoiceHistoryDto = {}): PaginatedResult<InvoiceHistoryEntry> {
    const from = filters.from ? new Date(filters.from) : undefined;
    const to = filters.to ? new Date(filters.to) : undefined;

    const entries = this.getEntries(invoiceId)
      .filter((e) => !filters.type || e.type === filters.type)
      .filter((e) => !from || e.occurredAt >= from)
      .filter((e) => !to || e.occurredAt <= to);
    if (filters.sortOrder === 'desc') entries.reverse();

    return paginate(entries, filters.page ?? 1, filters.limit ?? 20);
  }

  getMilestones(invoiceId: string): InvoiceMilestones {
    const invoice = this.invoiceService.findOne(invoiceId);
    const entries = this.getEntries(invoiceId);
    const firstTime = (matches: (entry: InvoiceHistoryEntry) => boolean): Date | null =>
      entries.find(matches)?.occurredAt ?? null;

    const listedAt = firstTime((e) => e.type === InvoiceEventType.LISTED);
    const fullyFundedAt = firstTime((e) => e.status === InvoiceStatus.FULLY_FUNDED);
    return {
      invoiceId,
      status: invoice.status,
      createdAt: invoice.createdAt,
      listedAt,
      firstFundedAt: firstTime((e) => e.type === InvoiceEventType.FUNDED),
      fullyFundedAt,
      settledAt: firstTime((e) =>
        [InvoiceEventType.REPAID, InvoiceEventType.DEFAULTED].includes(e.type),
      ),
      fundingCount: entries.filter((e) => e.type === InvoiceEventType.FUNDED).length,
      daysToFund:
        listedAt && fullyFundedAt ? (fullyFundedAt.getTime() - listedAt.getTime()) / DAY_MS : null,
    };
  }

  /** A copy of the entries, oldest first. Throws if the invoice does not exist. */
  private getEntries(invoiceId: string): InvoiceHistoryEntry[] {
    const invoice = this.invoiceService.findOne(invoiceId);
    return [...(this.history.get(invoice.id) ?? [])];
  }

  private record(event: InvoiceEvent): void {
    if (event.type === InvoiceEventType.DELETED) {
      this.history.delete(event.invoiceId);
      return;
    }
    const entries = this.history.get(event.invoiceId) ?? [];
    entries.push({
      id: crypto.randomUUID(),
      type: event.type,
      status: event.status,
      amount: event.amount,
      changedFields: event.changedFields,
      occurredAt: event.occurredAt,
    });
    this.history.set(event.invoiceId, entries);
  }
}

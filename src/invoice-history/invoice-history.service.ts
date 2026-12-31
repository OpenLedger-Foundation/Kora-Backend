import { Injectable } from '@nestjs/common';
import { InvoiceEvent, InvoiceEvents, InvoiceEventType } from '../invoice/invoice-events';
import { InvoiceHistoryEntry } from './entities/invoice-history-entry.entity';

@Injectable()
export class InvoiceHistoryService {
  // In-memory store (invoiceId → entries, oldest first) — replace with DB in production
  private readonly history = new Map<string, InvoiceHistoryEntry[]>();

  constructor(events: InvoiceEvents) {
    events.subscribe((event) => this.record(event));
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

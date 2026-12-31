import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceNotFoundException } from '../common/exceptions/invoice-not-found.exception';
import { PaginatedResult, paginate } from '../common/types';
import { Invoice } from '../invoice/entities/invoice.entity';
import { InvoiceService } from '../invoice/invoice.service';
import { AddToWatchlistDto, FilterWatchlistDto, WatchlistSortField } from './dto/watchlist.dto';
import { WatchlistEntry } from './entities/watchlist-entry.entity';

export const MAX_WATCHLIST_SIZE = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WatchlistItem extends WatchlistEntry {
  invoice: Invoice;
  /** USDC still needed to fully fund the invoice. */
  remainingAmount: number;
  percentFunded: number;
  /** Whole days until the due date, negative once overdue. */
  daysUntilDue: number;
  statusChanged: boolean;
}

@Injectable()
export class WatchlistService {
  // In-memory store (wallet → invoiceId → entry) — replace with DB in production
  private readonly watchlists = new Map<string, Map<string, WatchlistEntry>>();

  constructor(private readonly invoiceService: InvoiceService) {}

  add(wallet: string, dto: AddToWatchlistDto): WatchlistEntry {
    const invoice = this.invoiceService.findOne(dto.invoiceId);
    const entries = this.watchlists.get(wallet) ?? new Map<string, WatchlistEntry>();
    if (entries.has(invoice.id)) {
      throw new ConflictException('Invoice is already on your watchlist');
    }
    if (entries.size >= MAX_WATCHLIST_SIZE) {
      throw new BadRequestException(`A watchlist can hold at most ${MAX_WATCHLIST_SIZE} invoices`);
    }

    const now = new Date();
    const entry: WatchlistEntry = {
      invoiceId: invoice.id,
      note: dto.note || undefined,
      statusWhenAdded: invoice.status,
      addedAt: now,
      updatedAt: now,
    };
    entries.set(invoice.id, entry);
    this.watchlists.set(wallet, entries);
    return entry;
  }

  remove(wallet: string, invoiceId: string): void {
    this.findEntry(wallet, invoiceId);
    this.watchlists.get(wallet)!.delete(invoiceId);
  }

  updateNote(wallet: string, invoiceId: string, note: string): WatchlistEntry {
    const entry = this.findEntry(wallet, invoiceId);
    entry.note = note || undefined;
    entry.updatedAt = new Date();
    return entry;
  }

  list(wallet: string, filters: FilterWatchlistDto = {}): PaginatedResult<WatchlistItem> {
    const { status, riskTier, sortBy = 'addedAt', sortOrder = 'desc' } = filters;
    const direction = sortOrder === 'asc' ? 1 : -1;

    const items = this.getItems(wallet)
      .filter((i) => !status || i.invoice.status === status)
      .filter((i) => !riskTier || i.invoice.riskTier === riskTier)
      .sort((a, b) => direction * (this.sortValue(a, sortBy) - this.sortValue(b, sortBy)));

    return paginate(items, filters.page ?? 1, filters.limit ?? 20);
  }

  private sortValue(item: WatchlistItem, field: WatchlistSortField): number {
    return field === 'discountRate' ? item.invoice.discountRate : Number(item[field]);
  }

  private getItems(wallet: string): WatchlistItem[] {
    const items: WatchlistItem[] = [];
    for (const entry of this.watchlists.get(wallet)?.values() ?? []) {
      const invoice = this.findInvoice(entry.invoiceId);
      if (invoice) items.push(this.toItem(entry, invoice));
    }
    return items;
  }

  /** Issuers can delete pending invoices, so a watched one may be gone. */
  private findInvoice(id: string): Invoice | null {
    try {
      return this.invoiceService.findOne(id);
    } catch (error) {
      if (error instanceof InvoiceNotFoundException) return null;
      throw error;
    }
  }

  private toItem(entry: WatchlistEntry, invoice: Invoice): WatchlistItem {
    return {
      ...entry,
      invoice,
      remainingAmount: invoice.financingAmount - invoice.amountFunded,
      percentFunded: (invoice.amountFunded / invoice.financingAmount) * 100,
      daysUntilDue: Math.ceil((new Date(invoice.dueDate).getTime() - Date.now()) / DAY_MS),
      statusChanged: invoice.status !== entry.statusWhenAdded,
    };
  }

  private findEntry(wallet: string, invoiceId: string): WatchlistEntry {
    const entry = this.watchlists.get(wallet)?.get(invoiceId);
    if (!entry) throw new NotFoundException('Invoice is not on your watchlist');
    return entry;
  }
}

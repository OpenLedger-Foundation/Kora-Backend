import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceService } from '../invoice/invoice.service';
import { AddToWatchlistDto } from './dto/watchlist.dto';
import { WatchlistEntry } from './entities/watchlist-entry.entity';

export const MAX_WATCHLIST_SIZE = 200;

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

  private findEntry(wallet: string, invoiceId: string): WatchlistEntry {
    const entry = this.watchlists.get(wallet)?.get(invoiceId);
    if (!entry) throw new NotFoundException('Invoice is not on your watchlist');
    return entry;
  }
}

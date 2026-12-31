import { BadRequestException, Injectable } from '@nestjs/common';
import { InvoiceService } from '../invoice/invoice.service';
import { FilterInvoicesDto, FundInvoiceDto } from './dto/marketplace.dto';
import { Invoice } from '../invoice/entities/invoice.entity';
import { InvoiceStatus, paginate } from '../common/types';

// Position: investor wallet → invoiceId → amount funded
const positions = new Map<string, Map<string, number>>();

@Injectable()
export class MarketplaceService {
  constructor(private readonly invoiceService: InvoiceService) {}

  getListings(filters: FilterInvoicesDto, page = 1, limit = 20) {
    const { data } = this.invoiceService.findAll(1, 9999);
    let listed = data.filter(
      (i) => i.status === InvoiceStatus.LISTED || i.status === InvoiceStatus.PARTIALLY_FUNDED,
    );

    if (filters.riskTier) listed = listed.filter((i) => i.riskTier === filters.riskTier);
    if (filters.category) listed = listed.filter((i) => i.category === filters.category);
    if (filters.jurisdiction) listed = listed.filter((i) => i.jurisdiction === filters.jurisdiction);
    if (filters.minApr != null) listed = listed.filter((i) => i.discountRate >= filters.minApr!);
    if (filters.maxApr != null) listed = listed.filter((i) => i.discountRate <= filters.maxApr!);
    if (filters.minAmount != null) listed = listed.filter((i) => i.amount >= filters.minAmount!);
    if (filters.maxAmount != null) listed = listed.filter((i) => i.amount <= filters.maxAmount!);

    if (filters.sortBy) {
      const field = filters.sortBy as keyof (typeof listed)[0];
      const dir = filters.sortOrder === 'desc' ? -1 : 1;
      listed.sort((a, b) => {
        const av = a[field] as any;
        const bv = b[field] as any;
        return av < bv ? -dir : av > bv ? dir : 0;
      });
    }

    return paginate(listed, page, limit);
  }

  fund(walletAddress: string, dto: FundInvoiceDto): Invoice {
    const updated = this.invoiceService.updateFunding(dto.invoiceId, dto.amount, walletAddress);
    if (!positions.has(walletAddress)) positions.set(walletAddress, new Map());
    const wallet = positions.get(walletAddress)!;
    wallet.set(dto.invoiceId, (wallet.get(dto.invoiceId) ?? 0) + dto.amount);
    return updated;
  }

  getPositions(walletAddress: string) {
    const wallet = positions.get(walletAddress) ?? new Map<string, number>();
    return [...wallet.entries()].map(([invoiceId, invested]) => {
      const invoice = this.invoiceService.findOne(invoiceId);
      const expectedYield = invested * (invoice.discountRate / 100);
      return { invoiceId, invested, expectedYield, invoice };
    });
  }

  /** Principal a wallet holds in one invoice. */
  getPositionAmount(walletAddress: string, invoiceId: string): number {
    return positions.get(walletAddress)?.get(invoiceId) ?? 0;
  }

  /** Wallets currently holding a position in an invoice. */
  getInvestors(invoiceId: string): string[] {
    return [...positions.entries()]
      .filter(([, invoices]) => invoices.has(invoiceId))
      .map(([wallet]) => wallet);
  }

  /** Move principal in an invoice from one wallet to another. */
  transferPosition(from: string, to: string, invoiceId: string, amount: number): void {
    const held = this.getPositionAmount(from, invoiceId);
    if (amount <= 0 || amount > held) {
      throw new BadRequestException('Transfer amount exceeds the position held');
    }
    const sender = positions.get(from)!;
    if (amount === held) sender.delete(invoiceId);
    else sender.set(invoiceId, held - amount);

    if (!positions.has(to)) positions.set(to, new Map());
    positions.get(to)!.set(invoiceId, this.getPositionAmount(to, invoiceId) + amount);
  }
}

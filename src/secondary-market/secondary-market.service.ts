import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, PaginatedResult, paginate } from '../common/types';
import { Invoice } from '../invoice/entities/invoice.entity';
import { InvoiceService } from '../invoice/invoice.service';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { BrowseListingsDto, BuyListingDto, CreateListingDto } from './dto/secondary-market.dto';
import { ListingStatus, PositionListing } from './entities/position-listing.entity';

export interface ListingView extends PositionListing {
  /** Principal plus yield the buyer should receive when the invoice is repaid. */
  expectedPayout: number;
  /** Buyer return on the ask price, in %. Negative when priced above the payout. */
  yieldPercent: number;
  invoice: Invoice;
}

@Injectable()
export class SecondaryMarketService {
  // In-memory store — replace with DB in production
  private readonly listings = new Map<string, PositionListing>();

  constructor(
    private readonly invoiceService: InvoiceService,
    private readonly marketplaceService: MarketplaceService,
  ) {}

  createListing(sellerWallet: string, dto: CreateListingDto): PositionListing {
    this.assertTradable(this.invoiceService.findOne(dto.invoiceId));

    const available = this.availablePrincipal(sellerWallet, dto.invoiceId);
    if (dto.principal > available) {
      throw new BadRequestException(`Only ${available} USDC of this position is available to sell`);
    }

    const now = new Date();
    const listing: PositionListing = {
      id: crypto.randomUUID(),
      invoiceId: dto.invoiceId,
      sellerWallet,
      principal: dto.principal,
      askPrice: dto.askPrice,
      status: ListingStatus.OPEN,
      createdAt: now,
      updatedAt: now,
    };
    this.listings.set(listing.id, listing);
    return listing;
  }

  /** Open listings that can still be bought, newest first by default. */
  browse(filters: BrowseListingsDto): PaginatedResult<ListingView> {
    const { invoiceId, riskTier, maxPrice, minYield, sortBy = 'createdAt', sortOrder = 'desc' } = filters;
    const direction = sortOrder === 'asc' ? 1 : -1;

    const results = [...this.listings.values()]
      .filter((l) => l.status === ListingStatus.OPEN)
      .map((l) => this.toView(l))
      .filter((l) => this.isTradable(l.invoice))
      .filter((l) => !invoiceId || l.invoiceId === invoiceId)
      .filter((l) => !riskTier || l.invoice.riskTier === riskTier)
      .filter((l) => maxPrice == null || l.askPrice <= maxPrice)
      .filter((l) => minYield == null || l.yieldPercent >= minYield)
      .sort((a, b) => direction * (Number(a[sortBy]) - Number(b[sortBy])));

    return paginate(results, filters.page ?? 1, filters.limit ?? 20);
  }

  getListing(id: string): ListingView {
    return this.toView(this.findOne(id));
  }

  /** Every listing the wallet is selling or buying, in any status, newest first. */
  findByWallet(wallet: string): { selling: ListingView[]; buying: ListingView[] } {
    const views = [...this.listings.values()].reverse().map((l) => this.toView(l));
    return {
      selling: views.filter((l) => l.sellerWallet === wallet),
      buying: views.filter((l) => l.buyerWallet === wallet),
    };
  }

  cancel(id: string, wallet: string): PositionListing {
    const listing = this.findOwn(id, wallet);
    this.assertStatus(listing, ListingStatus.OPEN);
    return this.update(listing, { status: ListingStatus.CANCELLED });
  }

  /**
   * Reserve a listing after paying the seller. The position does not move until
   * the seller confirms, because the payment is not checked on-chain here.
   */
  buy(id: string, buyerWallet: string, dto: BuyListingDto): PositionListing {
    const listing = this.findOne(id);
    if (listing.sellerWallet === buyerWallet) {
      throw new BadRequestException('You cannot buy your own listing');
    }
    this.assertStatus(listing, ListingStatus.OPEN);
    this.assertTradable(this.invoiceService.findOne(listing.invoiceId));

    const settlementTxHash = dto.settlementTxHash.toLowerCase();
    if ([...this.listings.values()].some((l) => l.settlementTxHash === settlementTxHash)) {
      throw new ConflictException('This transaction already settles another listing');
    }
    return this.update(listing, {
      status: ListingStatus.PENDING_SETTLEMENT,
      buyerWallet,
      settlementTxHash,
    });
  }

  /** Seller confirms the payment arrived, which hands over the position. */
  confirm(id: string, wallet: string): PositionListing {
    const listing = this.findOwn(id, wallet);
    this.assertStatus(listing, ListingStatus.PENDING_SETTLEMENT);
    this.marketplaceService.transferPosition(
      listing.sellerWallet,
      listing.buyerWallet!,
      listing.invoiceId,
      listing.principal,
    );
    return this.update(listing, { status: ListingStatus.SOLD, soldAt: new Date() });
  }

  /** Seller did not receive the payment: put the listing back on the market. */
  reject(id: string, wallet: string): PositionListing {
    const listing = this.findOwn(id, wallet);
    this.assertStatus(listing, ListingStatus.PENDING_SETTLEMENT);
    return this.update(listing, {
      status: ListingStatus.OPEN,
      buyerWallet: undefined,
      settlementTxHash: undefined,
    });
  }

  private findOwn(id: string, wallet: string): PositionListing {
    const listing = this.findOne(id);
    if (listing.sellerWallet !== wallet) {
      throw new ForbiddenException('Only the seller can do this');
    }
    return listing;
  }

  private assertStatus(listing: PositionListing, expected: ListingStatus): void {
    if (listing.status !== expected) {
      throw new ConflictException(`Listing is ${listing.status}, expected ${expected}`);
    }
  }

  private update(listing: PositionListing, changes: Partial<PositionListing>): PositionListing {
    return Object.assign(listing, changes, { updatedAt: new Date() });
  }

  private findOne(id: string): PositionListing {
    const listing = this.listings.get(id);
    if (!listing) throw new NotFoundException(`Listing with id "${id}" was not found`);
    return listing;
  }

  private toView(listing: PositionListing): ListingView {
    const invoice = this.invoiceService.findOne(listing.invoiceId);
    const expectedPayout = listing.principal * (1 + invoice.discountRate / 100);
    const yieldPercent = ((expectedPayout - listing.askPrice) / listing.askPrice) * 100;
    return { ...listing, expectedPayout, yieldPercent, invoice };
  }

  /** Principal held minus what is already on offer, so nothing is sold twice. */
  private availablePrincipal(wallet: string, invoiceId: string): number {
    const onOffer = [...this.listings.values()]
      .filter((l) => l.sellerWallet === wallet && l.invoiceId === invoiceId)
      .filter((l) => l.status === ListingStatus.OPEN || l.status === ListingStatus.PENDING_SETTLEMENT)
      .reduce((sum, l) => sum + l.principal, 0);
    return this.marketplaceService.getPositionAmount(wallet, invoiceId) - onOffer;
  }

  private isTradable(invoice: Invoice): boolean {
    return (
      invoice.status === InvoiceStatus.PARTIALLY_FUNDED || invoice.status === InvoiceStatus.FULLY_FUNDED
    );
  }

  private assertTradable(invoice: Invoice): void {
    if (!this.isTradable(invoice)) {
      throw new BadRequestException(`Positions in a ${invoice.status} invoice cannot be traded`);
    }
  }
}

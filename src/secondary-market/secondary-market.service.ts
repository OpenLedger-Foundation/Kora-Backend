import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus } from '../common/types';
import { Invoice } from '../invoice/entities/invoice.entity';
import { InvoiceService } from '../invoice/invoice.service';
import { MarketplaceService } from '../marketplace/marketplace.service';
import { CreateListingDto } from './dto/secondary-market.dto';
import { ListingStatus, PositionListing } from './entities/position-listing.entity';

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

  findOne(id: string): PositionListing {
    const listing = this.listings.get(id);
    if (!listing) throw new NotFoundException(`Listing with id "${id}" was not found`);
    return listing;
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

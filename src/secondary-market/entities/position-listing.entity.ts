export enum ListingStatus {
  OPEN = 'open',
  PENDING_SETTLEMENT = 'pending_settlement', // Buyer reports payment, seller must confirm
  SOLD = 'sold',
  CANCELLED = 'cancelled',
}

/** An investor's offer to sell part or all of a funded position. */
export class PositionListing {
  id: string;
  invoiceId: string;
  sellerWallet: string;
  principal: number;         // USDC principal being sold
  askPrice: number;          // USDC price for the whole listing
  status: ListingStatus;
  buyerWallet?: string;
  settlementTxHash?: string; // Stellar transaction paying the seller
  soldAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

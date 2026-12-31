export enum NotificationType {
  INVOICE_FUNDED = 'invoice_funded',
  INVOICE_FULLY_FUNDED = 'invoice_fully_funded',
  INVOICE_REPAID = 'invoice_repaid',
  INVOICE_DEFAULTED = 'invoice_defaulted',
  SALE_PAYMENT_REPORTED = 'sale_payment_reported', // To the seller, who must confirm
  SALE_CONFIRMED = 'sale_confirmed',               // To the buyer
  SALE_REJECTED = 'sale_rejected',                 // To the buyer
}

export class Notification {
  id: string;
  type: NotificationType;
  message: string;
  invoiceId: string;
  listingId?: string;       // Secondary market listing, for sale notifications
  readAt: Date | null;
  createdAt: Date;
}

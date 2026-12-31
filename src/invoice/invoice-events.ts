import { Injectable, Logger } from '@nestjs/common';
import { InvoiceStatus } from '../common/types';

export enum InvoiceEventType {
  CREATED = 'created',
  UPDATED = 'updated',
  LISTED = 'listed',
  FUNDED = 'funded',
  REPAID = 'repaid',
  DEFAULTED = 'defaulted',
  DELETED = 'deleted',
}

export interface InvoiceEvent {
  type: InvoiceEventType;
  invoiceId: string;
  invoiceNumber: string;
  issuerWallet: string;
  /** Status after the change. */
  status: InvoiceStatus;
  /** Investor behind a FUNDED event, when known. */
  investorWallet?: string;
  /** USDC credited by a FUNDED event. */
  amount?: number;
  /** Fields whose value changed in an UPDATED event. */
  changedFields?: string[];
  occurredAt: Date;
}

export type InvoiceEventHandler = (event: InvoiceEvent) => void;

/** In-process events that let other modules react to invoice changes. */
@Injectable()
export class InvoiceEvents {
  private readonly logger = new Logger(InvoiceEvents.name);
  private readonly handlers: InvoiceEventHandler[] = [];

  subscribe(handler: InvoiceEventHandler): void {
    this.handlers.push(handler);
  }

  /** The change has already happened, so a failing handler is logged, not rethrown. */
  emit(event: InvoiceEvent): void {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (error) {
        this.logger.error(`Handler failed for invoice event "${event.type}"`, (error as Error)?.stack);
      }
    }
  }
}

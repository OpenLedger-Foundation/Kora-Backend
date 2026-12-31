export enum KycStatus {
  UNVERIFIED = 'unverified',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

/** INDIVIDUAL goes through KYC, BUSINESS goes through KYB. */
export enum KycSubjectType {
  INDIVIDUAL = 'individual',
  BUSINESS = 'business',
}

/**
 * Verification state for a wallet. Identity documents stay with the provider;
 * only the outcome is kept here.
 */
export class KycRecord {
  referenceId: string;       // Shared with the provider to correlate webhooks
  walletAddress: string;
  subjectType: KycSubjectType;
  status: KycStatus;
  reason?: string;           // Set by the provider when rejected
  expiresAt?: Date;          // Approval is no longer valid after this date
  lastEventAt?: Date;        // occurredAt of the newest webhook applied
  createdAt: Date;
  updatedAt: Date;
}

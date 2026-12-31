import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { KycWebhookDto, StartKycDto } from './dto/kyc.dto';
import { KycRecord, KycStatus } from './entities/kyc-record.entity';

export interface KycStatusView {
  walletAddress: string;
  status: KycStatus;
  record: KycRecord | null;
}

export interface KycWebhookResult {
  /** False when the event was a repeat or older than one already applied. */
  applied: boolean;
  status: KycStatus;
}

@Injectable()
export class KycService {
  // In-memory stores — replace with DB in production
  private readonly recordsByWallet = new Map<string, KycRecord>();
  private readonly walletByReference = new Map<string, string>();
  private readonly processedEvents = new Set<string>();

  /**
   * Open a verification for a wallet. Calling it again while one is pending
   * returns the same record, so a client can safely retry.
   */
  start(walletAddress: string, dto: StartKycDto): KycRecord {
    const existing = this.recordsByWallet.get(walletAddress);
    if (existing) {
      const status = this.effectiveStatus(existing);
      if (status === KycStatus.APPROVED) {
        throw new ConflictException('Wallet is already verified');
      }
      if (status === KycStatus.PENDING) {
        if (existing.subjectType !== dto.subjectType) {
          throw new ConflictException(`A ${existing.subjectType} verification is already pending`);
        }
        return existing;
      }
      // Rejected or expired: a late event for the old attempt must not touch the new one
      this.walletByReference.delete(existing.referenceId);
    }

    const now = new Date();
    const record: KycRecord = {
      referenceId: crypto.randomUUID(),
      walletAddress,
      subjectType: dto.subjectType,
      status: KycStatus.PENDING,
      createdAt: now,
      updatedAt: now,
    };
    this.recordsByWallet.set(walletAddress, record);
    this.walletByReference.set(record.referenceId, walletAddress);
    return record;
  }

  getStatus(walletAddress: string): KycStatusView {
    const record = this.recordsByWallet.get(walletAddress);
    if (!record) return { walletAddress, status: KycStatus.UNVERIFIED, record: null };
    const status = this.effectiveStatus(record);
    return { walletAddress, status, record: { ...record, status } };
  }

  isVerified(walletAddress: string): boolean {
    return this.getStatus(walletAddress).status === KycStatus.APPROVED;
  }

  /**
   * Apply a provider decision. Providers retry and can deliver out of order,
   * so repeated and stale events are acknowledged without changing anything.
   */
  handleWebhook(dto: KycWebhookDto): KycWebhookResult {
    const wallet = this.walletByReference.get(dto.referenceId);
    const record = wallet ? this.recordsByWallet.get(wallet) : undefined;
    if (!record) {
      throw new NotFoundException(`No verification found for reference "${dto.referenceId}"`);
    }

    const occurredAt = new Date(dto.occurredAt);
    const isRepeat = this.processedEvents.has(dto.eventId);
    const isStale = record.lastEventAt != null && occurredAt < record.lastEventAt;
    this.processedEvents.add(dto.eventId);
    if (isRepeat || isStale) return { applied: false, status: this.effectiveStatus(record) };

    record.status = dto.status;
    record.reason = dto.status === KycStatus.REJECTED ? dto.reason : undefined;
    record.expiresAt =
      dto.status === KycStatus.APPROVED && dto.expiresAt ? new Date(dto.expiresAt) : undefined;
    record.lastEventAt = occurredAt;
    record.updatedAt = new Date();
    return { applied: true, status: this.effectiveStatus(record) };
  }

  /** An approval past its expiry date reads as EXPIRED. */
  private effectiveStatus(record: KycRecord): KycStatus {
    const lapsed = record.expiresAt != null && record.expiresAt.getTime() <= Date.now();
    return record.status === KycStatus.APPROVED && lapsed ? KycStatus.EXPIRED : record.status;
  }
}

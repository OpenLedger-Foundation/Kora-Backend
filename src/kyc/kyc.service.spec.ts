import { ConflictException, NotFoundException } from '@nestjs/common';
import { KycWebhookDto } from './dto/kyc.dto';
import { KycStatus, KycSubjectType } from './entities/kyc-record.entity';
import { KycService } from './kyc.service';

const WALLET = 'GWALLET';

describe('KycService', () => {
  let service: KycService;

  beforeEach(() => {
    service = new KycService();
  });

  const start = () => service.start(WALLET, { subjectType: KycSubjectType.INDIVIDUAL });
  const event = (referenceId: string, overrides: Partial<KycWebhookDto> = {}): KycWebhookDto => ({
    eventId: 'evt-1',
    referenceId,
    status: KycStatus.APPROVED,
    occurredAt: '2026-01-02T00:00:00Z',
    ...overrides,
  });

  it('reports UNVERIFIED for an unknown wallet', () => {
    expect(service.getStatus(WALLET)).toEqual({
      walletAddress: WALLET, status: KycStatus.UNVERIFIED, record: null,
    });
  });

  it('returns the same record when started twice', () => {
    expect(start().referenceId).toBe(start().referenceId);
    expect(service.isVerified(WALLET)).toBe(false);
  });

  it('refuses to switch subject type while pending', () => {
    start();
    expect(() => service.start(WALLET, { subjectType: KycSubjectType.BUSINESS })).toThrow(ConflictException);
  });

  it('verifies the wallet on approval and blocks a restart', () => {
    expect(service.handleWebhook(event(start().referenceId))).toEqual({
      applied: true, status: KycStatus.APPROVED,
    });
    expect(service.isVerified(WALLET)).toBe(true);
    expect(() => start()).toThrow(ConflictException);
  });

  it('ignores a repeated event', () => {
    const { referenceId } = start();
    service.handleWebhook(event(referenceId));
    const repeat = service.handleWebhook(event(referenceId, { status: KycStatus.REJECTED }));
    expect(repeat).toEqual({ applied: false, status: KycStatus.APPROVED });
  });

  it('ignores an event older than the last one applied', () => {
    const { referenceId } = start();
    service.handleWebhook(event(referenceId));
    const stale = service.handleWebhook(
      event(referenceId, { eventId: 'evt-0', status: KycStatus.PENDING, occurredAt: '2026-01-01T00:00:00Z' }),
    );
    expect(stale).toEqual({ applied: false, status: KycStatus.APPROVED });
  });

  it('keeps the reason and issues a new reference after rejection', () => {
    const { referenceId } = start();
    service.handleWebhook(event(referenceId, { status: KycStatus.REJECTED, reason: 'Blurry document' }));
    expect(service.getStatus(WALLET).record?.reason).toBe('Blurry document');

    expect(start().referenceId).not.toBe(referenceId);
    expect(() => service.handleWebhook(event(referenceId, { eventId: 'evt-2' }))).toThrow(NotFoundException);
    expect(service.isVerified(WALLET)).toBe(false);
  });

  it('treats a lapsed approval as EXPIRED and allows a restart', () => {
    service.handleWebhook(event(start().referenceId, { expiresAt: '2020-01-01T00:00:00Z' }));
    expect(service.getStatus(WALLET).status).toBe(KycStatus.EXPIRED);
    expect(service.isVerified(WALLET)).toBe(false);
    expect(start().status).toBe(KycStatus.PENDING);
  });

  it('throws for an unknown reference', () => {
    expect(() => service.handleWebhook(event('nope'))).toThrow(NotFoundException);
  });
});

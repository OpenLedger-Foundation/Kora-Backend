import {
  CanActivate,
  ExecutionContext,
  Injectable,
  RawBodyRequest,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';

export const KYC_SIGNATURE_HEADER = 'x-kyc-signature';
export const KYC_TIMESTAMP_HEADER = 'x-kyc-timestamp';

const TOLERANCE_SECONDS = 5 * 60;

/** Hex HMAC-SHA256 of `<unix seconds>.<raw body>`. */
export function signKycPayload(secret: string, timestamp: string, rawBody: Buffer | string): string {
  return createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
}

/** Only lets through webhook calls signed with KYC_WEBHOOK_SECRET in the last five minutes. */
@Injectable()
export class KycWebhookGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>('KYC_WEBHOOK_SECRET', '');
    if (!secret) throw new ServiceUnavailableException('KYC webhooks are not configured');

    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const signature = req.get(KYC_SIGNATURE_HEADER) ?? '';
    const timestamp = req.get(KYC_TIMESTAMP_HEADER) ?? '';

    const age = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (!/^\d+$/.test(timestamp) || age > TOLERANCE_SECONDS) {
      throw new UnauthorizedException('Missing or expired webhook timestamp');
    }

    const expected = Buffer.from(signKycPayload(secret, timestamp, req.rawBody ?? ''), 'hex');
    const received = Buffer.from(signature, 'hex');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return true;
  }
}

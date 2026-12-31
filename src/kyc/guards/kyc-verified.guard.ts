import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticatedRequest } from '../../auth/authenticated-request.interface';
import { KycService } from '../kyc.service';

/**
 * Requires a verified wallet when KYC_REQUIRED=true, otherwise lets everyone
 * through. Place it after JwtAuthGuard, which sets the wallet.
 */
@Injectable()
export class KycVerifiedGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly kycService: KycService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.config.get<string>('KYC_REQUIRED', 'false') !== 'true') return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!this.kycService.isVerified(user.walletAddress)) {
      throw new ForbiddenException('Wallet must complete KYC/KYB verification first');
    }
    return true;
  }
}

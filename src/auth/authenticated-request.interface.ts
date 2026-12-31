import { Request } from 'express';

/** Request after JwtAuthGuard has attached the wallet from the token. */
export interface AuthenticatedRequest extends Request {
  user: { walletAddress: string };
}

import { Body, Controller, Get, HttpCode, HttpStatus, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { KycWebhookDto, StartKycDto } from './dto/kyc.dto';
import { KYC_SIGNATURE_HEADER, KYC_TIMESTAMP_HEADER, KycWebhookGuard } from './guards/kyc-webhook.guard';
import { KycService } from './kyc.service';

@ApiTags('kyc')
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Start KYC/KYB verification for the authenticated wallet' })
  @Post('start')
  start(@Request() req: AuthenticatedRequest, @Body() dto: StartKycDto) {
    return this.kycService.start(req.user.walletAddress, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get verification status of the authenticated wallet' })
  @Get('status')
  status(@Request() req: AuthenticatedRequest) {
    return this.kycService.getStatus(req.user.walletAddress);
  }

  @ApiHeader({ name: KYC_SIGNATURE_HEADER, description: 'Hex HMAC-SHA256 of "<timestamp>.<raw body>"' })
  @ApiHeader({ name: KYC_TIMESTAMP_HEADER, description: 'Unix time in seconds' })
  @UseGuards(KycWebhookGuard)
  @ApiOperation({ summary: 'Receive a verification decision from the KYC provider' })
  @HttpCode(HttpStatus.OK)
  @Post('webhook')
  webhook(@Body() dto: KycWebhookDto) {
    return this.kycService.handleWebhook(dto);
  }
}

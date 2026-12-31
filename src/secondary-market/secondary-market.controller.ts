import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, Request, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { KycVerifiedGuard } from '../kyc/guards/kyc-verified.guard';
import { BrowseListingsDto, BuyListingDto, CreateListingDto } from './dto/secondary-market.dto';
import { SecondaryMarketService } from './secondary-market.service';

@ApiTags('secondary-market')
@Controller('secondary-market/listings')
export class SecondaryMarketController {
  constructor(private readonly secondaryMarketService: SecondaryMarketService) {}

  @ApiOperation({ summary: 'Browse positions for sale' })
  @Get()
  browse(@Query() filters: BrowseListingsDto) {
    return this.secondaryMarketService.browse(filters);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get my listings and purchases' })
  @Get('my')
  myListings(@Request() req: AuthenticatedRequest) {
    return this.secondaryMarketService.findByWallet(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Get a listing by ID' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.secondaryMarketService.getListing(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, KycVerifiedGuard)
  @ApiOperation({ summary: 'Offer part or all of a position for sale' })
  @Post()
  create(@Request() req: AuthenticatedRequest, @Body() dto: CreateListingDto) {
    return this.secondaryMarketService.createListing(req.user.walletAddress, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Cancel an open listing (seller only)' })
  @Delete(':id')
  cancel(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.secondaryMarketService.cancel(id, req.user.walletAddress);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, KycVerifiedGuard)
  @ApiOperation({ summary: 'Buy a listing by reporting the payment transaction' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/buy')
  buy(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: BuyListingDto) {
    return this.secondaryMarketService.buy(id, req.user.walletAddress, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Confirm payment and transfer the position (seller only)' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/confirm')
  confirm(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.secondaryMarketService.confirm(id, req.user.walletAddress);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Report payment not received and reopen the listing (seller only)' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/reject')
  reject(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.secondaryMarketService.reject(id, req.user.walletAddress);
  }
}

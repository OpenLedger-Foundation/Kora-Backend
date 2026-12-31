import { Controller, Get, Header, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { holdingsToCsv } from './holdings-csv';
import { PortfolioService } from './portfolio.service';

@ApiTags('portfolio')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portfolio')
export class PortfolioController {
  constructor(private readonly portfolioService: PortfolioService) {}

  @ApiOperation({ summary: 'Totals, yield and default rate of my investments' })
  @Get()
  summary(@Request() req: AuthenticatedRequest) {
    return this.portfolioService.getSummary(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'List my holdings' })
  @Get('holdings')
  holdings(@Request() req: AuthenticatedRequest) {
    return this.portfolioService.getHoldings(req.user.walletAddress);
  }

  @ApiOperation({ summary: 'Download my holdings as CSV' })
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="kora-holdings.csv"')
  @Get('holdings/export')
  exportHoldings(@Request() req: AuthenticatedRequest): string {
    return holdingsToCsv(this.portfolioService.getHoldings(req.user.walletAddress));
  }

  @ApiOperation({ summary: 'Spread of my active principal, with concentration warnings' })
  @Get('allocation')
  allocation(@Request() req: AuthenticatedRequest) {
    const wallet = req.user.walletAddress;
    return {
      ...this.portfolioService.getAllocation(wallet),
      warnings: this.portfolioService.getConcentrationWarnings(wallet),
    };
  }

  @ApiOperation({ summary: 'My expected payouts by due month' })
  @Get('maturities')
  maturities(@Request() req: AuthenticatedRequest) {
    return this.portfolioService.getMaturitySchedule(req.user.walletAddress);
  }
}

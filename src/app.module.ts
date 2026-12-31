import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { InvoiceModule } from './invoice/invoice.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { IpfsModule } from './ipfs/ipfs.module';
import { StellarModule } from './stellar/stellar.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { KycModule } from './kyc/kyc.module';
import { SecondaryMarketModule } from './secondary-market/secondary-market.module';
import { WatchlistModule } from './watchlist/watchlist.module';
import { InvoiceHistoryModule } from './invoice-history/invoice-history.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { LoggerMiddleware } from './common/middleware/logger.middleware';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      {
        ttl: parseInt(process.env.THROTTLE_TTL ?? '60') * 1000,
        limit: parseInt(process.env.THROTTLE_LIMIT ?? '100'),
      },
    ]),
    AuthModule,
    InvoiceModule,
    MarketplaceModule,
    IpfsModule,
    StellarModule,
    AnalyticsModule,
    HealthModule,
    KycModule,
    SecondaryMarketModule,
    WatchlistModule,
    InvoiceHistoryModule,
    NotificationsModule,
    PortfolioModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggerMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

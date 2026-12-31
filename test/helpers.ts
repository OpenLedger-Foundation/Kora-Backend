import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { KoraValidationPipe } from '../src/common/pipes/validation.pipe';
import { InvoiceCategory } from '../src/common/types';

/** Boot the app with the same pipe, prefix and raw body setting as main.ts. */
export async function createTestApp(): Promise<INestApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication<NestExpressApplication>({ rawBody: true, logger: false });
  app.useGlobalPipes(new KoraValidationPipe());
  app.setGlobalPrefix('api/v1');
  await app.init();
  return app;
}

export function bearer(app: INestApplication, wallet: string): string {
  return `Bearer ${app.get(JwtService, { strict: false }).sign({ sub: wallet })}`;
}

export const invoiceBody = {
  invoiceNumber: 'INV-E2E',
  issuerName: 'Acme Ltd',
  debtorName: 'BigCorp',
  debtorAddress: '1 Main St',
  amount: 10_000,
  currency: 'USD',
  issueDate: '2026-01-01',
  dueDate: '2099-01-01',
  description: 'Services',
  category: InvoiceCategory.SERVICES,
  jurisdiction: 'NG',
  discountRate: 10,
  minimumInvestment: 100,
};
